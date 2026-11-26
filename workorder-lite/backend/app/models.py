from datetime import UTC, datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

from app.status import WorkOrderStatus


def utc_now() -> datetime:
    # MySQL DATETIME has no timezone; always persist UTC and add Z at the API boundary.
    return datetime.now(UTC).replace(tzinfo=None)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "wol_users"
    __table_args__ = (CheckConstraint("role IN ('USER', 'ADMIN')", name="ck_users_role"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(60), nullable=False)
    role: Mapped[str] = mapped_column(String(5), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utc_now)


class LoginSession(Base):
    __tablename__ = "wol_login_sessions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("wol_users.id"), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False)
    revoked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class WorkOrder(Base):
    __tablename__ = "wol_work_orders"
    __table_args__ = (
        Index("ix_work_orders_status", "status"),
        Index("ix_work_orders_created_at", "created_at"),
        Index("ix_work_orders_creator_id", "creator_id"),
        Index("ix_orders_priority_id", "priority", "id"),
        Index("ix_orders_creator_priority_id", "creator_id", "priority", "id"),
        Index("ix_orders_creator_created_id", "creator_id", "created_at", "id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    creator_id: Mapped[int | None] = mapped_column(ForeignKey("wol_users.id"), nullable=True)
    legacy_imported: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="0"
    )
    priority: Mapped[int] = mapped_column(Integer, nullable=False, default=2, server_default="2")
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    requester_name: Mapped[str] = mapped_column(String(100), nullable=False)
    requester_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=WorkOrderStatus.PENDING.value,
        server_default=WorkOrderStatus.PENDING.value,
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(), nullable=False, default=utc_now, onupdate=utc_now
    )

    status_history: Mapped[list["StatusHistory"]] = relationship(
        back_populates="work_order",
        cascade="all, delete-orphan",
        order_by="(StatusHistory.changed_at, StatusHistory.id)",
    )


class StatusHistory(Base):
    __tablename__ = "wol_status_history"
    __table_args__ = (
        Index("ix_status_history_work_order_id", "work_order_id"),
        Index("ix_status_history_actor_id", "actor_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    work_order_id: Mapped[int] = mapped_column(ForeignKey("wol_work_orders.id"), nullable=False)
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("wol_users.id"), nullable=True)
    from_status: Mapped[str | None] = mapped_column(String(20), nullable=True)
    to_status: Mapped[str] = mapped_column(String(20), nullable=False)
    note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    changed_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utc_now)

    work_order: Mapped[WorkOrder] = relationship(back_populates="status_history")
