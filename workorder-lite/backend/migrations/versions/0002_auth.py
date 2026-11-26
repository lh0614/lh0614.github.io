"""Add authentication and nullable attribution without rewriting existing records."""

import sqlalchemy as sa
from alembic import context, op

revision = "0002_auth"
down_revision = "0001_work_orders"
branch_labels = None
depends_on = None


def upgrade() -> None:
    if not context.is_offline_mode():
        inspector = sa.inspect(op.get_bind())
        if {"wol_users", "wol_login_sessions"} & set(inspector.get_table_names()):
            raise RuntimeError("Authentication tables already exist; refusing to adopt them")
        for table, names in (
            ("wol_work_orders", {"creator_id", "legacy_imported"}),
            ("wol_status_history", {"actor_id"}),
        ):
            if names & {column["name"] for column in inspector.get_columns(table)}:
                raise RuntimeError("Attribution columns already exist; inspect partial migration")
    op.create_table(
        "wol_users",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("username", sa.String(32), nullable=False, unique=True),
        sa.Column("password_hash", sa.String(60), nullable=False),
        sa.Column("role", sa.String(5), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.CheckConstraint("role IN ('USER', 'ADMIN')", name="ck_users_role"),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
    )
    op.create_table(
        "wol_login_sessions",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("wol_users.id"), nullable=False),
        sa.Column("expires_at", sa.DateTime(), nullable=False),
        sa.Column("revoked", sa.Boolean(), nullable=False),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
    )
    # Inline REFERENCES supports additive SQLite tests without table-copy/drop operations.
    # MySQL needs an explicit FK constraint instead of an inline REFERENCES clause.
    sqlite = op.get_bind().dialect.name == "sqlite"
    if sqlite:
        op.execute(
            "ALTER TABLE wol_work_orders ADD COLUMN creator_id INTEGER REFERENCES wol_users(id)"
        )
        op.execute(
            "ALTER TABLE wol_status_history ADD COLUMN actor_id INTEGER REFERENCES wol_users(id)"
        )
    else:
        op.add_column("wol_work_orders", sa.Column("creator_id", sa.Integer(), nullable=True))
        op.add_column("wol_status_history", sa.Column("actor_id", sa.Integer(), nullable=True))
        op.create_foreign_key(
            "fk_orders_creator", "wol_work_orders", "wol_users", ["creator_id"], ["id"]
        )
        op.create_foreign_key(
            "fk_history_actor", "wol_status_history", "wol_users", ["actor_id"], ["id"]
        )
    op.add_column(
        "wol_work_orders",
        sa.Column("legacy_imported", sa.Boolean(), nullable=False, server_default="0"),
    )
    op.create_index("ix_work_orders_creator_id", "wol_work_orders", ["creator_id"])
    op.create_index("ix_status_history_actor_id", "wol_status_history", ["actor_id"])
    # Assignment is a separate explicit admin command, not fabricated migration authorship.


def downgrade() -> None:
    raise RuntimeError("Destructive downgrade is disabled to preserve users and work orders")
