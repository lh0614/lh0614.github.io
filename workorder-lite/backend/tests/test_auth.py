import secrets
from datetime import UTC, datetime, timedelta

import bcrypt
import jwt
import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.admin import create_admin, main
from app.auth import COOKIE, ISSUER, signing_key
from app.models import LoginSession, User, WorkOrder

ORDER_PAYLOAD = {"title": "权限验证", "description": "隔离数据库测试", "requester_name": "测试"}


def register(client, username):
    credentials = {"username": username, "password": secrets.token_urlsafe(18)}
    response = client.post("/api/auth/register", json=credentials)
    assert response.status_code == 201
    assert response.json()["role"] == "USER"
    assert set(response.json()) == {"id", "username", "role"}
    return credentials, response.json()["id"]


def login(client, credentials):
    assert client.post("/api/auth/login", json=credentials).status_code == 200


def test_registration_login_logout_and_hash(anonymous, engine):
    credentials, user_id = register(anonymous, "first-user")
    with Session(engine) as db:
        user = db.get(User, user_id)
        assert user.password_hash.startswith("$2b$")
        assert bcrypt.checkpw(credentials["password"].encode(), user.password_hash.encode())
    response = anonymous.post("/api/auth/login", json=credentials)
    assert response.status_code == 200
    cookie = response.headers["set-cookie"]
    assert "HttpOnly" in cookie and "SameSite=strict" in cookie and "Path=/api" in cookie
    assert "token" not in response.json()
    original = anonymous.cookies.get(COOKIE)
    assert anonymous.get("/api/auth/me").json()["id"] == user_id
    assert anonymous.post("/api/auth/logout").status_code == 204
    assert anonymous.get("/api/auth/me").status_code == 401
    anonymous.cookies.set(COOKIE, original)
    assert anonymous.get("/api/work-orders").status_code == 401
    with Session(engine) as db:
        assert db.scalar(select(LoginSession)).revoked


def test_registration_rejects_privilege_fields_and_duplicate(anonymous):
    credentials, _ = register(anonymous, "regular-user")
    assert anonymous.post("/api/auth/register", json=credentials).status_code == 409
    response = anonymous.post("/api/auth/register", json=credentials | {"role": "ADMIN"})
    assert response.status_code == 422
    assert credentials["password"] not in response.text
    assert (
        anonymous.post(
            "/api/auth/register", json=credentials | {"username": "REGULAR-USER"}
        ).status_code
        == 409
    )
    for password in ["x", "x" * 73, "中" * 25]:
        response = anonymous.post(
            "/api/auth/register", json={"username": "invalid-user", "password": password}
        )
        assert response.status_code == 422
        assert "input" not in response.text and "ctx" not in response.text
    wrong = credentials | {"password": secrets.token_urlsafe(20)}
    assert anonymous.post("/api/auth/login", json=wrong).status_code == 401


def test_unauthed_and_csrf_requests_are_rejected(anonymous):
    assert anonymous.get("/api/work-orders").status_code == 401
    assert anonymous.get("/api/work-orders/1").status_code == 401
    assert anonymous.post("/api/work-orders", json=ORDER_PAYLOAD).status_code == 401
    assert (
        anonymous.patch(
            "/api/work-orders/1/status", json={"target_status": "cancelled"}
        ).status_code
        == 401
    )
    anonymous.headers.pop("X-Workorder-Client")
    assert anonymous.post("/api/auth/logout").status_code == 403
    assert anonymous.post("/api/auth/login", json={}).status_code == 403


def test_ownership_enforced_on_search_detail_update_and_history(anonymous, engine):
    first, first_id = register(anonymous, "first-owner")
    second, second_id = register(anonymous, "second-owner")
    login(anonymous, first)
    response = anonymous.post("/api/work-orders", json=ORDER_PAYLOAD)
    assert response.status_code == 201
    order = response.json()
    assert order["creator_id"] == first_id and not order["legacy_imported"]
    assert order["status_history"][0]["actor_id"] == first_id
    assert (
        anonymous.post(
            "/api/work-orders", json=ORDER_PAYLOAD | {"creator_id": second_id}
        ).status_code
        == 422
    )
    login(anonymous, second)
    for params in [
        {},
        {"q": str(order["id"])},
        {"q": ORDER_PAYLOAD["title"]},
        {"status": "pending"},
    ]:
        assert anonymous.get("/api/work-orders", params=params).json()["total"] == 0
    assert anonymous.get(f"/api/work-orders/{order['id']}").status_code == 404
    assert (
        anonymous.patch(
            f"/api/work-orders/{order['id']}/status", json={"target_status": "in_progress"}
        ).status_code
        == 404
    )
    with Session(engine) as db:
        legacy = WorkOrder(**ORDER_PAYLOAD)
        db.add(legacy)
        db.commit()
        legacy_id = legacy.id
    assert anonymous.get(f"/api/work-orders/{legacy_id}").status_code == 404
    admin_password = secrets.token_urlsafe(18)
    with Session(engine) as db:
        admin_id = create_admin(db, "local-admin", admin_password, [legacy_id]).id
    login(anonymous, {"username": "local-admin", "password": admin_password})
    assert anonymous.get("/api/work-orders").json()["total"] == 2
    inherited = anonymous.get(f"/api/work-orders/{legacy_id}").json()
    assert inherited["creator_id"] == admin_id and inherited["legacy_imported"]
    response = anonymous.patch(
        f"/api/work-orders/{order['id']}/status", json={"target_status": "in_progress"}
    )
    assert response.status_code == 200
    assert response.json()["status_history"][-1]["actor_id"] == admin_id
    login(anonymous, first)
    assert anonymous.get("/api/work-orders").json()["total"] == 1
    assert (
        anonymous.patch(
            f"/api/work-orders/{order['id']}/status", json={"target_status": "completed"}
        ).status_code
        == 200
    )
    assert (
        anonymous.patch(
            f"/api/work-orders/{order['id']}/status", json={"target_status": "cancelled"}
        ).status_code
        == 409
    )


def test_jwt_tampering_expiry_and_session_revocation(anonymous, engine):
    credentials, user_id = register(anonymous, "token-user")
    login(anonymous, credentials)
    with Session(engine) as db:
        session_id = db.scalar(select(LoginSession.id))
    now = datetime.now(UTC)
    claims = {
        "sub": str(user_id),
        "jti": session_id,
        "iss": ISSUER,
        "aud": ISSUER,
        "iat": now,
        "exp": now + timedelta(hours=1),
    }
    tokens = [
        "invalid",
        jwt.encode(claims, secrets.token_urlsafe(48), algorithm="HS256"),
        jwt.encode(claims | {"exp": now - timedelta(seconds=1)}, signing_key(), algorithm="HS256"),
        jwt.encode(claims | {"sub": "99999"}, signing_key(), algorithm="HS256"),
        jwt.encode(claims | {"role": "ADMIN"}, signing_key(), algorithm="HS384"),
    ]
    for token in tokens:
        anonymous.cookies.clear()
        anonymous.cookies.set(COOKIE, token)
        assert anonymous.get("/api/work-orders").status_code == 401
    # A signed role claim cannot override the role loaded from the database.
    anonymous.cookies.set(
        COOKIE, jwt.encode(claims | {"role": "ADMIN"}, signing_key(), algorithm="HS256")
    )
    assert anonymous.get("/api/auth/me").json()["role"] == "USER"


def test_admin_command_interactive_and_no_overwrite(monkeypatch, capsys, engine):
    password = secrets.token_urlsafe(18)
    with Session(engine) as db:
        old = WorkOrder(**ORDER_PAYLOAD)
        db.add(old)
        db.commit()
        old_id, old_time = old.id, old.updated_at
    monkeypatch.setattr("app.admin.get_engine", lambda: engine)
    monkeypatch.setattr(
        "sys.argv", ["admin", "--username", "codebear-admin", "--legacy-order", str(old_id)]
    )
    inputs = iter([password, password])
    monkeypatch.setattr("app.admin.hidden_input", lambda *_: next(inputs))
    main()
    assert password not in capsys.readouterr().out
    with Session(engine) as db:
        old = db.get(WorkOrder, old_id)
        assert old.legacy_imported and old.updated_at == old_time
        with pytest.raises(ValueError, match="已存在"):
            create_admin(db, "codebear-admin", secrets.token_urlsafe(18), [])
        with pytest.raises(ValueError, match="已归属"):
            create_admin(db, "another-admin", secrets.token_urlsafe(18), [old_id])


def test_mysql_connections_are_blocked_before_network():
    engine = create_engine("mysql+pymysql://localhost/codebear_test")
    with pytest.raises(RuntimeError, match="codebear_test is forbidden"), engine.connect():
        pytest.fail("Must never connect")
    engine.dispose()
