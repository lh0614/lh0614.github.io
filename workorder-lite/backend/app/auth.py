"""JWT cookies plus revocable server sessions; no tokens in response bodies or logs."""

import re
import secrets
from datetime import UTC, datetime, timedelta
from functools import lru_cache
from typing import Annotated, Literal

import bcrypt
import jwt
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, SecretStr, field_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import LoginSession, User, utc_now
from app.settings import setting

COOKIE = "wol_session"
ISSUER = "workorder-lite"
TTL_SECONDS = 3600
DB = Annotated[Session, Depends(get_db)]
router = APIRouter(prefix="/api/auth", tags=["auth"])


def normalize_username(value: str) -> str:
    value = value.strip().lower()
    if not re.fullmatch(r"[a-z0-9_-]{3,32}", value):
        raise ValueError("用户名须为 3–32 位英文字母、数字、下划线或短横线")
    return value


def validate_password(value: str) -> str:
    if not 8 <= len(value.encode("utf-8")) <= 72:
        raise ValueError("密码须为 8–72 个 UTF-8 字节")
    return value


class Credentials(BaseModel):
    model_config = ConfigDict(extra="forbid")
    username: str
    password: SecretStr

    @field_validator("username")
    @classmethod
    def username_valid(cls, value: str) -> str:
        return normalize_username(value)

    @field_validator("password")
    @classmethod
    def password_valid(cls, value: SecretStr) -> SecretStr:
        validate_password(value.get_secret_value())
        return value


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    username: str
    role: Literal["USER", "ADMIN"]


def hash_password(value: str) -> str:
    validate_password(value)
    return bcrypt.hashpw(value.encode(), bcrypt.gensalt(rounds=12)).decode()


@lru_cache
def signing_key() -> str:
    value = setting("JWT_SECRET")
    if value and len(value.encode()) < 32:
        raise RuntimeError("JWT_SECRET must contain at least 32 bytes")
    # Safe local default: random per-process key, never a committed/default secret.
    # Restart invalidates sessions unless the operator provides a persistent secret.
    return value or secrets.token_urlsafe(48)


@lru_cache
def dummy_hash() -> bytes:
    return bcrypt.hashpw(secrets.token_bytes(32), bcrypt.gensalt(rounds=12))


def unauthorized() -> HTTPException:
    return HTTPException(status_code=401, detail="请登录或重新登录")


def authenticated_session(request: Request, db: DB) -> LoginSession:
    token = request.cookies.get(COOKIE)
    if not token:
        raise unauthorized()
    try:
        claims = jwt.decode(
            token,
            signing_key(),
            algorithms=["HS256"],
            issuer=ISSUER,
            audience=ISSUER,
            options={"require": ["sub", "jti", "exp", "iat", "iss", "aud"]},
        )
        session = db.get(LoginSession, claims["jti"])
        if (
            session is None
            or session.revoked
            or session.expires_at <= utc_now()
            or str(session.user_id) != claims["sub"]
        ):
            raise unauthorized()
        return session
    except (jwt.InvalidTokenError, ValueError, TypeError, KeyError):
        raise unauthorized() from None


Login = Annotated[LoginSession, Depends(authenticated_session)]


def current_user(session: Login, db: DB) -> User:
    user = db.get(User, session.user_id)
    if user is None or user.role not in {"USER", "ADMIN"}:
        raise unauthorized()
    return user


CurrentUser = Annotated[User, Depends(current_user)]


@router.post("/register", response_model=UserRead, status_code=201)
def register(payload: Credentials, db: DB) -> User:
    user = User(
        username=payload.username,
        password_hash=hash_password(payload.password.get_secret_value()),
        role="USER",
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="用户名已被使用") from None
    return user


@router.post("/login", response_model=UserRead)
def login(payload: Credentials, response: Response, db: DB) -> User:
    user = db.scalar(select(User).where(User.username == payload.username))
    hashed = user.password_hash.encode() if user else dummy_hash()
    valid = bcrypt.checkpw(payload.password.get_secret_value().encode(), hashed)
    if not valid or user is None:
        raise HTTPException(status_code=401, detail="用户名或密码错误")
    now = datetime.now(UTC)
    expires = now + timedelta(seconds=TTL_SECONDS)
    session = LoginSession(
        id=secrets.token_hex(32),
        user_id=user.id,
        expires_at=expires.replace(tzinfo=None),
        revoked=False,
    )
    token = jwt.encode(
        {
            "sub": str(user.id),
            "jti": session.id,
            "iat": now,
            "exp": expires,
            "iss": ISSUER,
            "aud": ISSUER,
        },
        signing_key(),
        algorithm="HS256",
    )
    db.add(session)
    db.commit()
    response.set_cookie(
        COOKIE,
        token,
        max_age=TTL_SECONDS,
        httponly=True,
        samesite="strict",
        secure=setting("COOKIE_SECURE", "false").lower() == "true",
        path="/api",
    )
    response.headers["Cache-Control"] = "no-store"
    return user


@router.get("/me", response_model=UserRead)
def me(user: CurrentUser) -> User:
    return user


@router.post("/logout", status_code=204)
def logout(response: Response, session: Login, db: DB) -> None:
    session.revoked = True
    db.commit()
    response.delete_cookie(COOKIE, path="/api", httponly=True, samesite="strict")
