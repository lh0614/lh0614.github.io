from alembic import context
from alembic.util import CommandError
from sqlalchemy import create_engine, inspect, pool
from sqlalchemy.exc import SQLAlchemyError

from app.database import DatabaseConfigurationError, get_database_url
from app.models import Base

VERSION_TABLE = "wol_alembic_version"


def include_name(name, type_, _parent_names):
    # Autogeneration must never propose changes to another project's tables.
    return type_ != "table" or name in Base.metadata.tables


def run_migrations_offline() -> None:
    # Compile MySQL DDL without credentials or a database connection.
    context.configure(
        dialect_name="mysql",
        target_metadata=Base.metadata,
        literal_binds=True,
        version_table=VERSION_TABLE,
        include_name=include_name,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    try:
        engine = create_engine(
            get_database_url(),
            poolclass=pool.NullPool,
            hide_parameters=True,
            connect_args={"connect_timeout": 5},
        )
        with engine.connect() as connection:
            tables = set(inspect(connection).get_table_names())
            owned = set(Base.metadata.tables)
            if VERSION_TABLE not in tables and tables & owned:
                raise CommandError(
                    "Unversioned wol_ tables already exist; migration stopped without adopting "
                    "or modifying them. Inspect them manually before proceeding."
                )
            # Inspection starts a transaction. End it before configure() so Alembic
            # does not mistake it for an externally managed transaction and skip commit.
            connection.commit()
            context.configure(
                connection=connection,
                target_metadata=Base.metadata,
                version_table=VERSION_TABLE,
                include_name=include_name,
                compare_type=True,
            )
            with context.begin_transaction():
                context.run_migrations()
    except DatabaseConfigurationError as error:
        raise CommandError(str(error)) from None
    except SQLAlchemyError:
        raise CommandError(
            "Migration failed: check DATABASE_URL, database availability, permissions and "
            "existing wol_ tables. Connection details are intentionally hidden. "
            "MySQL DDL may be partially applied; do not delete existing data to retry."
        ) from None
    finally:
        if "engine" in locals():
            engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
