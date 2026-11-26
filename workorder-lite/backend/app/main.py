from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import func, or_, select, text, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, load_only, selectinload

from app.auth import CurrentUser
from app.auth import router as auth_router
from app.database import DatabaseConfigurationError, get_db
from app.models import StatusHistory, User, WorkOrder, utc_now
from app.schemas import (
    StatusUpdate,
    WorkOrderCreate,
    WorkOrderDetail,
    WorkOrderListResponse,
)
from app.status import ALLOWED_TRANSITIONS, WorkOrderStatus

app = FastAPI(title="workorder-lite", version="0.1.0")
DB = Annotated[Session, Depends(get_db)]
app.include_router(auth_router)


@app.middleware("http")
async def browser_safety(request: Request, call_next):
    # Custom header + no CORS prevents cross-site form/login/logout CSRF.
    if request.method in {"POST", "PATCH", "PUT", "DELETE"}:
        if request.headers.get("X-Workorder-Client") != "web":
            return JSONResponse(status_code=403, content={"detail": "请求来源校验失败"})
    response = await call_next(request)
    if request.url.path.startswith("/api"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
def validation_error(_request: Request, error: RequestValidationError) -> JSONResponse:
    # Pydantic's default error response can echo input passwords. Strip ALL inputs/ctx.
    return JSONResponse(
        status_code=422,
        content={
            "detail": [
                {"loc": item["loc"], "msg": "输入格式不正确", "type": item["type"]}
                for item in error.errors()
            ]
        },
    )


def visible_to(user: User):
    return [] if user.role == "ADMIN" else [WorkOrder.creator_id == user.id]


@app.exception_handler(DatabaseConfigurationError)
def configuration_error(_request: Request, _error: DatabaseConfigurationError) -> JSONResponse:
    return JSONResponse(status_code=503, content={"detail": "数据库配置不可用，请联系管理员"})


@app.exception_handler(SQLAlchemyError)
def database_error(_request: Request, _error: SQLAlchemyError) -> JSONResponse:
    # Never expose SQL, connection details or credentials through API errors.
    return JSONResponse(status_code=503, content={"detail": "数据库暂不可用，请稍后重试"})


@app.get("/api/health")
def health(db: DB) -> dict[str, str]:
    db.execute(text("SELECT 1"))
    return {"status": "ok"}


def load_order(db: Session, order_id: int, user: User) -> WorkOrder:
    order = db.scalar(
        select(WorkOrder)
        .options(selectinload(WorkOrder.status_history))
        .where(WorkOrder.id == order_id, *visible_to(user))
        .execution_options(populate_existing=True)
    )
    if order is None:
        raise HTTPException(status_code=404, detail="工单不存在")
    return order


@app.post("/api/work-orders", response_model=WorkOrderDetail, status_code=201)
def create_order(payload: WorkOrderCreate, user: CurrentUser, db: DB) -> WorkOrder:
    order = WorkOrder(
        **payload.model_dump(), status=WorkOrderStatus.PENDING.value, creator_id=user.id
    )
    order.status_history.append(
        StatusHistory(
            from_status=None,
            to_status=WorkOrderStatus.PENDING.value,
            note="创建工单",
            actor_id=user.id,
        )
    )
    db.add(order)
    db.commit()
    return load_order(db, order.id, user)


@app.get("/api/work-orders", response_model=WorkOrderListResponse)
def list_orders(
    user: CurrentUser,
    db: DB,
    q: Annotated[str, Query(max_length=120)] = "",
    status: WorkOrderStatus | None = None,
    page: Annotated[int, Query(ge=1, le=2_147_483_647)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
    sort_by: Literal["created_at", "priority"] = "created_at",
    sort_order: Literal["asc", "desc"] = "desc",
) -> dict:
    conditions = visible_to(user)
    keyword = q.strip()
    if keyword:
        # User '%' and '_' are literal characters, not SQL LIKE wildcards.
        matches = [
            column.contains(keyword, autoescape=True)
            for column in (
                WorkOrder.title,
                WorkOrder.description,
                WorkOrder.requester_name,
                WorkOrder.requester_email,
            )
        ]
        if keyword.isascii() and keyword.isdecimal() and len(keyword) <= 10:
            matches.append(WorkOrder.id == int(keyword))
        conditions.append(or_(*matches))
    if status is not None:
        conditions.append(WorkOrder.status == status.value)
    total = db.scalar(select(func.count()).select_from(WorkOrder).where(*conditions))
    offset = (page - 1) * page_size
    # Whitelist ORM columns; never interpolate client-provided SQL or attribute names.
    column = {"created_at": WorkOrder.created_at, "priority": WorkOrder.priority}[sort_by]
    ordering = (
        (column.asc(), WorkOrder.id.asc())
        if sort_order == "asc"
        else (column.desc(), WorkOrder.id.desc())
    )
    # A unique tie-breaker makes pages deterministic for unchanged data.
    # Avoid scanning an enormous offset when the requested page is already beyond the total.
    orders = []
    if offset < total:
        orders = db.scalars(
            select(WorkOrder)
            .options(
                load_only(
                    WorkOrder.id,
                    WorkOrder.title,
                    WorkOrder.creator_id,
                    WorkOrder.legacy_imported,
                    WorkOrder.priority,
                    WorkOrder.requester_name,
                    WorkOrder.requester_email,
                    WorkOrder.status,
                    WorkOrder.created_at,
                    WorkOrder.updated_at,
                )
            )
            .where(*conditions)
            .order_by(*ordering)
            .offset(offset)
            .limit(page_size)
        ).all()
    return {"items": orders, "total": total, "page": page, "page_size": page_size}


@app.get("/api/work-orders/{order_id}", response_model=WorkOrderDetail)
def get_order(order_id: int, user: CurrentUser, db: DB) -> WorkOrder:
    return load_order(db, order_id, user)


@app.patch("/api/work-orders/{order_id}/status", response_model=WorkOrderDetail)
def update_status(order_id: int, payload: StatusUpdate, user: CurrentUser, db: DB) -> WorkOrder:
    # Serialize transitions on MySQL. The conditional UPDATE is an additional stale-write guard.
    order = db.scalar(
        select(WorkOrder).where(WorkOrder.id == order_id, *visible_to(user)).with_for_update()
    )
    if order is None:
        raise HTTPException(status_code=404, detail="工单不存在")
    previous = WorkOrderStatus(order.status)
    if payload.target_status not in ALLOWED_TRANSITIONS[previous]:
        raise HTTPException(status_code=409, detail="不允许此状态变更，请刷新工单后重试")
    now = utc_now()
    result = db.execute(
        update(WorkOrder)
        .where(WorkOrder.id == order_id, WorkOrder.status == previous.value)
        .values(status=payload.target_status.value, updated_at=now)
        .execution_options(synchronize_session=False)
    )
    if result.rowcount != 1:
        raise HTTPException(status_code=409, detail="工单状态已变化，请刷新后重试")
    db.add(
        StatusHistory(
            work_order_id=order_id,
            actor_id=user.id,
            from_status=previous.value,
            to_status=payload.target_status.value,
            note=payload.note,
            changed_at=now,
        )
    )
    # The state change and history entry are committed atomically.
    db.commit()
    return load_order(db, order_id, user)
