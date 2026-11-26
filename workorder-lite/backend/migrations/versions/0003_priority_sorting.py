"""Add priority and list indexes without rewriting or deleting existing data."""

import sqlalchemy as sa
from alembic import context, op

revision = "0003_priority_sorting"
down_revision = "0002_auth"
branch_labels = None
depends_on = None

INDEXES = {
    "ix_orders_priority_id": ["priority", "id"],
    "ix_orders_creator_priority_id": ["creator_id", "priority", "id"],
    "ix_orders_creator_created_id": ["creator_id", "created_at", "id"],
}


def upgrade() -> None:
    if not context.is_offline_mode():
        inspector = sa.inspect(op.get_bind())
        columns = {column["name"] for column in inspector.get_columns("wol_work_orders")}
        indexes = {index["name"] for index in inspector.get_indexes("wol_work_orders")}
        if "priority" in columns or indexes & INDEXES.keys():
            raise RuntimeError("Priority schema already exists; inspect partial migration")
    op.add_column(
        "wol_work_orders",
        sa.Column("priority", sa.Integer(), nullable=False, server_default="2"),
    )
    for name, columns in INDEXES.items():
        op.create_index(name, "wol_work_orders", columns)


def downgrade() -> None:
    raise RuntimeError("Destructive downgrade is disabled to preserve work orders")
