import secrets

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app import settings
from app.auth import hash_password
from app.database import get_db
from app.main import app
from app.models import Base, User


@event.listens_for(Engine, "do_connect")
def forbid_external_database(dialect, _record, _args, _params):
    # Collection-time guard applies even without fixtures and to migration-created engines.
    if dialect.name != "sqlite":
        raise RuntimeError("Tests may only connect to isolated SQLite; codebear_test is forbidden")


@pytest.fixture(autouse=True)
def isolated_configuration(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "ENV_FILE", tmp_path / ".env")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("JWT_SECRET", raising=False)


@pytest.fixture
def engine():
    database = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )

    @event.listens_for(database, "connect")
    def foreign_keys(connection, _record):
        connection.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(database)
    yield database
    database.dispose()


@pytest.fixture
def anonymous(engine):
    def test_db():
        with Session(engine, expire_on_commit=False) as session:
            yield session

    app.dependency_overrides[get_db] = test_db
    try:
        with TestClient(
            app, raise_server_exceptions=False, headers={"X-Workorder-Client": "web"}
        ) as client:
            yield client
    finally:
        app.dependency_overrides.clear()


@pytest.fixture
def client(anonymous, engine):
    password = secrets.token_urlsafe(16)
    with Session(engine) as db:
        db.add(User(username="test-admin", password_hash=hash_password(password), role="ADMIN"))
        db.commit()
    assert (
        anonymous.post(
            "/api/auth/login", json={"username": "test-admin", "password": password}
        ).status_code
        == 200
    )
    return anonymous
