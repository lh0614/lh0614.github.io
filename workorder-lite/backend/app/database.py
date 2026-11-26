from collections.abc import Generator

from sqlalchemy import Engine, create_engine
from sqlalchemy.engine import URL, make_url
from sqlalchemy.exc import ArgumentError
from sqlalchemy.orm import Session

from app.settings import setting

_engine: Engine | None = None


class DatabaseConfigurationError(RuntimeError):
    pass


def get_database_url() -> URL:
    raw_url = setting("DATABASE_URL").strip()
    if not raw_url:
        raise DatabaseConfigurationError("DATABASE_URL environment variable is required")
    try:
        url = make_url(raw_url)
    except (ArgumentError, ValueError):
        raise DatabaseConfigurationError("DATABASE_URL is not a valid connection URL") from None
    if url.drivername != "mysql+pymysql" or url.database != "codebear_test":
        raise DatabaseConfigurationError(
            "DATABASE_URL must use mysql+pymysql and the existing codebear_test database"
        )
    return url.update_query_dict({"charset": "utf8mb4"})


def get_engine() -> Engine:
    global _engine
    if _engine is None:
        _engine = create_engine(
            get_database_url(),
            pool_pre_ping=True,
            pool_recycle=3600,
            connect_args={"connect_timeout": 5},
            hide_parameters=True,
        )
    return _engine


def get_db() -> Generator[Session]:
    with Session(get_engine(), expire_on_commit=False) as session:
        yield session
