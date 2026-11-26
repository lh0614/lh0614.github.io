"""Create only workorder-lite tables; never adopt or remove existing tables."""

import sqlalchemy as sa
from alembic import context, op

revision = "0001_work_orders"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    if not context.is_offline_mode():
        existing = set(sa.inspect(op.get_bind()).get_table_names())
        if existing & {"wol_work_orders", "wol_status_history"}:
            raise RuntimeError("workorder-lite tables already exist; refusing to overwrite them")
    op.create_table(
        "wol_work_orders",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("title", sa.String(120), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("requester_name", sa.String(100), nullable=False),
        sa.Column("requester_email", sa.String(255), nullable=True),
        sa.Column("status", sa.String(20), nullable=False, server_default="pending"),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
    )
    op.create_index("ix_work_orders_status", "wol_work_orders", ["status"])
    op.create_index("ix_work_orders_created_at", "wol_work_orders", ["created_at"])
    op.create_table(
        "wol_status_history",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "work_order_id", sa.Integer(), sa.ForeignKey("wol_work_orders.id"), nullable=False
        ),
        sa.Column("from_status", sa.String(20), nullable=True),
        sa.Column("to_status", sa.String(20), nullable=False),
        sa.Column("note", sa.String(500), nullable=True),
        sa.Column("changed_at", sa.DateTime(), nullable=False),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
    )
    op.create_index("ix_status_history_work_order_id", "wol_status_history", ["work_order_id"])


def downgrade() -> None:
    raise RuntimeError("Destructive downgrade is disabled to preserve existing work orders")
