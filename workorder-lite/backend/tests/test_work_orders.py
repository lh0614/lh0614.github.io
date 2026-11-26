import pytest
from sqlalchemy import event
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.models import StatusHistory, WorkOrder

PAYLOAD = {
    "title": " 打印机无法连接 ",
    "description": "三楼办公室打印机离线，请协助排查。",
    "requester_name": "测试用户",
    "requester_email": "user@example.com",
}
STATUSES = ["pending", "in_progress", "completed", "cancelled"]
ALLOWED = {
    ("pending", "in_progress"),
    ("pending", "cancelled"),
    ("in_progress", "completed"),
    ("in_progress", "cancelled"),
}


def create(client, **overrides):
    response = client.post("/api/work-orders", json=PAYLOAD | overrides)
    assert response.status_code == 201
    return response.json()


def test_create_detail_and_health(client):
    order = create(client)
    assert order["title"] == PAYLOAD["title"].strip()
    assert order["status"] == "pending"
    assert order["created_at"].endswith("Z")
    assert order["status_history"][0]["from_status"] is None
    assert order["status_history"][0]["to_status"] == "pending"
    assert client.get(f"/api/work-orders/{order['id']}").json() == order
    assert client.get("/api/health").json() == {"status": "ok"}


def test_complete_lifecycle_and_history(client):
    order = create(client)
    for status in ("in_progress", "completed"):
        response = client.patch(
            f"/api/work-orders/{order['id']}/status",
            json={"target_status": status, "note": f"改为 {status}"},
        )
        assert response.status_code == 200
        assert response.json()["status"] == status
    detail = client.get(f"/api/work-orders/{order['id']}").json()
    history = detail["status_history"]
    assert [entry["to_status"] for entry in history] == ["pending", "in_progress", "completed"]
    assert history[-1]["from_status"] == "in_progress"
    assert history[-1]["note"] == "改为 completed"
    assert detail["updated_at"] >= detail["created_at"]
    assert all(entry["changed_at"].endswith("Z") for entry in history)


@pytest.mark.parametrize("source", STATUSES)
@pytest.mark.parametrize("target", STATUSES)
def test_transition_matrix(client, engine, source, target):
    with Session(engine) as session:
        order = WorkOrder(**PAYLOAD, status=source)
        session.add(order)
        session.commit()
        order_id = order.id
    response = client.patch(
        f"/api/work-orders/{order_id}/status", json={"target_status": target, "note": "测试"}
    )
    allowed = (source, target) in ALLOWED
    assert response.status_code == (200 if allowed else 409)
    detail = client.get(f"/api/work-orders/{order_id}").json()
    assert detail["status"] == (target if allowed else source)
    assert len(detail["status_history"]) == (1 if allowed else 0)


def test_search_filter_pagination_and_literal_wildcards(client):
    first = create(client, title="网络 100%_故障")
    second = create(
        client, title="鼠标失灵", requester_name="小李", requester_email="li@example.com"
    )
    client.patch(f"/api/work-orders/{second['id']}/status", json={"target_status": "cancelled"})
    listing = client.get("/api/work-orders", params={"page_size": 1}).json()
    assert listing["total"] == 2
    assert listing["items"][0]["id"] == second["id"]
    assert (
        client.get("/api/work-orders", params={"page": 2, "page_size": 1}).json()["items"][0]["id"]
        == first["id"]
    )
    for query in ("100%_", "网络", str(first["id"])):
        results = client.get("/api/work-orders", params={"q": query}).json()
        assert [order["id"] for order in results["items"]] == [first["id"]]
    for query in ("小李", "li@example.com"):
        results = client.get("/api/work-orders", params={"q": query, "status": "cancelled"}).json()
        assert results["total"] == 1
        assert results["items"][0]["id"] == second["id"]
    assert client.get("/api/work-orders", params={"q": "办公室"}).json()["total"] == 2
    for query in ("' OR 1=1 --", "无匹配"):
        assert client.get("/api/work-orders", params={"q": query}).json()["total"] == 0
    assert client.get("/api/work-orders", params={"status": "completed"}).json()["items"] == []


@pytest.mark.parametrize(
    "overrides",
    [
        {"title": " "},
        {"title": "x" * 121},
        {"description": " "},
        {"description": "x" * 5001},
        {"requester_name": ""},
        {"requester_name": "x" * 101},
        {"requester_email": "invalid"},
        {"status": "completed"},
    ],
)
def test_invalid_create(client, overrides):
    assert client.post("/api/work-orders", json=PAYLOAD | overrides).status_code == 422
    assert client.get("/api/work-orders").json()["total"] == 0


def test_optional_fields_and_not_found(client):
    order = create(client, requester_email=" ")
    assert order["requester_email"] is None
    response = client.patch(
        f"/api/work-orders/{order['id']}/status", json={"target_status": "cancelled", "note": " "}
    )
    assert response.json()["status_history"][-1]["note"] is None
    assert client.get("/api/work-orders/99999").status_code == 404
    assert (
        client.patch(
            "/api/work-orders/99999/status", json={"target_status": "in_progress"}
        ).status_code
        == 404
    )


@pytest.mark.parametrize(
    "params", [{"page": 0}, {"page_size": 101}, {"status": "unknown"}, {"q": "x" * 121}]
)
def test_invalid_list_query(client, params):
    assert client.get("/api/work-orders", params=params).status_code == 422


@pytest.mark.parametrize(
    "payload",
    [{"target_status": "unknown"}, {"target_status": "in_progress", "note": "x" * 501}],
)
def test_invalid_status_payload(client, payload):
    order = create(client)
    assert client.patch(f"/api/work-orders/{order['id']}/status", json=payload).status_code == 422


def test_state_and_history_rollback_together(client):
    order = create(client)

    def fail_history(*_args):
        raise SQLAlchemyError("Simulated history write failure")

    event.listen(StatusHistory, "before_insert", fail_history)
    try:
        response = client.patch(
            f"/api/work-orders/{order['id']}/status", json={"target_status": "in_progress"}
        )
        assert response.status_code == 503
        assert "Simulated" not in response.text
    finally:
        event.remove(StatusHistory, "before_insert", fail_history)
    detail = client.get(f"/api/work-orders/{order['id']}").json()
    assert detail["status"] == "pending"
    assert len(detail["status_history"]) == 1
