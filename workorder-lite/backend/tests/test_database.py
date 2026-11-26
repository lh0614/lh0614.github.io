import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app import database
from app.database import DatabaseConfigurationError, get_database_url, get_db
from app.main import app


@pytest.mark.parametrize(
    "url",
    [
        "",
        "not-a-url",
        "sqlite://",
        "mysql+pymysql://localhost/another_database",
        "mysql+pymysql://localhost:invalid/codebear_test",
    ],
)
def test_reject_missing_or_wrong_database(monkeypatch, url):
    monkeypatch.setenv("DATABASE_URL", url)
    with pytest.raises(DatabaseConfigurationError):
        get_database_url()


def test_correct_database_and_charset(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "mysql+pymysql://localhost/codebear_test?charset=latin1")
    url = get_database_url()
    assert url.database == "codebear_test"
    assert url.drivername == "mysql+pymysql"
    assert url.query["charset"] == "utf8mb4"


def test_environment_overrides_backend_dotenv(monkeypatch, tmp_path):
    from app import settings

    env_file = tmp_path / ".env"
    env_file.write_text("DATABASE_URL=mysql+pymysql://dotenv-host/codebear_test\n")
    monkeypatch.setattr(settings, "ENV_FILE", env_file)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert get_database_url().host == "dotenv-host"
    monkeypatch.setenv("DATABASE_URL", "mysql+pymysql://environment-host/codebear_test")
    assert get_database_url().host == "environment-host"
    monkeypatch.setenv("DATABASE_URL", "")
    with pytest.raises(DatabaseConfigurationError):
        get_database_url()


def test_missing_configuration_is_safe(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setattr(database, "_engine", None)
    with TestClient(app, raise_server_exceptions=False) as client:
        response = client.get("/api/health")
    assert response.status_code == 503
    assert response.json() == {"detail": "数据库配置不可用，请联系管理员"}


def test_database_errors_do_not_leak_details():
    def unavailable():
        raise OperationalError("private connection details", {}, Exception("private details"))
        yield  # pragma: no cover

    app.dependency_overrides[get_db] = unavailable
    try:
        with TestClient(app, raise_server_exceptions=False) as client:
            response = client.get("/api/health")
        assert response.status_code == 503
        assert "private" not in response.text
    finally:
        app.dependency_overrides.clear()
