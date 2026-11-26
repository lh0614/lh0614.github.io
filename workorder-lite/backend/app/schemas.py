from datetime import UTC, datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.status import WorkOrderStatus


def as_utc(value: datetime) -> datetime:
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


UTCDatetime = Annotated[datetime, AfterValidator(as_utc)]
# Numeric ranks keep SQL ordering aligned with business priority (low < normal < high).
Priority = Annotated[int, Field(strict=True, ge=1, le=3)]


class WorkOrderCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    title: str = Field(min_length=1, max_length=120)
    description: str = Field(min_length=1, max_length=5000)
    requester_name: str = Field(min_length=1, max_length=100)
    requester_email: EmailStr | None = Field(default=None, max_length=255)
    priority: Priority = 2

    @field_validator("requester_email", mode="before")
    @classmethod
    def empty_email_to_none(cls, value: str | None) -> str | None:
        if isinstance(value, str) and not value.strip():
            return None
        return value


class StatusUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    target_status: WorkOrderStatus
    note: str | None = Field(default=None, max_length=500)

    @field_validator("note", mode="before")
    @classmethod
    def empty_note_to_none(cls, value: str | None) -> str | None:
        if isinstance(value, str) and not value.strip():
            return None
        return value


class StatusHistoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    actor_id: int | None
    from_status: WorkOrderStatus | None
    to_status: WorkOrderStatus
    note: str | None
    changed_at: UTCDatetime


class WorkOrderSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    creator_id: int | None
    legacy_imported: bool
    priority: Priority
    requester_name: str
    requester_email: str | None
    status: WorkOrderStatus
    created_at: UTCDatetime
    updated_at: UTCDatetime


class WorkOrderDetail(WorkOrderSummary):
    description: str
    status_history: list[StatusHistoryRead]


class WorkOrderListResponse(BaseModel):
    items: list[WorkOrderSummary]
    total: int
    page: int
    page_size: int
