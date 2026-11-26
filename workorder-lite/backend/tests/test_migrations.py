import importlib.util
import io
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import create_engine, inspect, text

ROOT = Path(__file__).resolve().parents[1]


def test_offline_mysql_migration_is_additive():
    output = io.StringIO()
    config = Config(str(ROOT / "alembic.ini"), output_buffer=output)
    command.upgrade(config, "head", sql=True)
    sql = output.getvalue()
    assert "CREATE TABLE wol_work_orders" in sql
    assert "CREATE TABLE wol_status_history" in sql
    assert "CREATE TABLE wol_alembic_version" in sql
    assert "ENGINE=InnoDB" in sql
    assert "CHARSET=utf8mb4" in sql
    assert "DROP " not in sql.upper()
    assert "DELETE " not in sql.upper()
    assert "TRUNCATE " not in sql.upper()


def test_revision_preserves_unrelated_data_and_rejects_collision(monkeypatch):
    spec = importlib.util.spec_from_file_location(
        "initial_migration", ROOT / "migrations/versions/0001_create_work_orders.py"
    )
    revision = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(revision)
    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE unrelated (id INTEGER PRIMARY KEY, value TEXT)"))
        connection.execute(text("INSERT INTO unrelated VALUES (1, 'keep me')"))
        context = MigrationContext.configure(connection)
        monkeypatch.setattr(revision.context, "is_offline_mode", lambda: False)
        with Operations.context(context):
            revision.upgrade()
            assert {"wol_work_orders", "wol_status_history"} <= set(
                inspect(connection).get_table_names()
            )
            assert connection.scalar(text("SELECT value FROM unrelated")) == "keep me"
            with pytest.raises(RuntimeError, match="refusing to overwrite"):
                revision.upgrade()
            with pytest.raises(RuntimeError, match="disabled"):
                revision.downgrade()
            assert connection.scalar(text("SELECT value FROM unrelated")) == "keep me"
    engine.dispose()


def test_online_upgrade_records_revision_and_is_repeatable(monkeypatch, tmp_path):
    from app import database

    url = f"sqlite:///{tmp_path / 'migration.db'}"
    engine = create_engine(url)
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE unrelated (id INTEGER PRIMARY KEY, value TEXT)"))
        connection.execute(text("INSERT INTO unrelated VALUES (1, 'keep me')"))
    # Run the real env.py online flow, but only against a disposable test-owned database.
    monkeypatch.setattr(database, "get_database_url", lambda: url)
    monkeypatch.setattr("sqlalchemy.create_engine", lambda *_args, **_kwargs: create_engine(url))
    config = Config(str(ROOT / "alembic.ini"))
    command.upgrade(config, "0001_work_orders")
    with engine.begin() as connection:
        connection.execute(
            text(
                "INSERT INTO wol_work_orders (id, title, description, requester_name, status, "
                "created_at, updated_at) VALUES (7, 'legacy', 'preserve', 'unknown', 'completed', "
                "'2026-01-01', '2026-01-02')"
            )
        )
        connection.execute(
            text(
                "INSERT INTO wol_status_history (id, work_order_id, from_status, to_status, "
                "note, changed_at) VALUES (8, 7, 'in_progress', 'completed', 'keep history', "
                "'2026-01-02')"
            )
        )
        old_order = tuple(connection.execute(text("SELECT * FROM wol_work_orders")).one())
        old_history = tuple(connection.execute(text("SELECT * FROM wol_status_history")).one())
    command.upgrade(config, "head")
    command.upgrade(config, "head")
    command.check(config)
    with engine.connect() as connection:
        assert connection.scalar(text("SELECT version_num FROM wol_alembic_version")) == (
            "0003_priority_sorting"
        )
        assert connection.scalar(text("SELECT value FROM unrelated")) == "keep me"
        assert (
            tuple(
                connection.execute(
                    text(
                        "SELECT id, title, description, requester_name, requester_email, "
                        "status, created_at, updated_at FROM wol_work_orders"
                    )
                ).one()
            )
            == old_order
        )
        assert (
            tuple(
                connection.execute(
                    text(
                        "SELECT id, work_order_id, from_status, to_status, note, changed_at "
                        "FROM wol_status_history"
                    )
                ).one()
            )
            == old_history
        )
        assert connection.scalar(text("SELECT priority FROM wol_work_orders")) == 2
        indexes = {item["name"] for item in inspect(connection).get_indexes("wol_work_orders")}
        assert {
            "ix_orders_priority_id",
            "ix_orders_creator_priority_id",
            "ix_orders_creator_created_id",
        } <= indexes
        assert connection.scalar(text("SELECT creator_id FROM wol_work_orders")) is None
        assert connection.scalar(text("SELECT actor_id FROM wol_status_history")) is None
        assert len(inspect(connection).get_foreign_keys("wol_work_orders")) == 1
        assert len(inspect(connection).get_foreign_keys("wol_status_history")) == 2
    engine.dispose()


def test_online_collision_stops_before_creating_version_table(monkeypatch, tmp_path):
    from alembic.util import CommandError

    from app import database

    url = f"sqlite:///{tmp_path / 'collision.db'}"
    engine = create_engine(url)
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE wol_work_orders (id INTEGER PRIMARY KEY)"))
        connection.execute(text("INSERT INTO wol_work_orders VALUES (7)"))
    monkeypatch.setattr(database, "get_database_url", lambda: url)
    monkeypatch.setattr("sqlalchemy.create_engine", lambda *_args, **_kwargs: create_engine(url))
    with pytest.raises(CommandError, match="Unversioned"):
        command.upgrade(Config(str(ROOT / "alembic.ini")), "head")
    with engine.connect() as connection:
        assert "wol_alembic_version" not in inspect(connection).get_table_names()
        assert connection.scalar(text("SELECT id FROM wol_work_orders")) == 7
    engine.dispose()
