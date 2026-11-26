from datetime import datetime, timedelta

from sqlalchemy import event, select
from sqlalchemy.orm import Session

from app.models import User, WorkOrder


def seed(engine, count=105):
    with Session(engine) as db:
        owner = db.scalar(select(User))
        rows = [
            WorkOrder(
                title=f"page-test-{index}",
                description="large detail is not needed in a list",
                requester_name="pagination",
                creator_id=owner.id,
                priority=index % 3 + 1,
                created_at=datetime(2026, 1, 1) + timedelta(days=index % 4),
                status="pending" if index % 2 else "cancelled",
            )
            for index in range(count)
        ]
        db.add_all(rows)
        db.commit()
        return [
            {"id": row.id, "created_at": row.created_at, "priority": row.priority} for row in rows
        ]


def test_pagination_limits_and_sorting_are_database_side(client, engine):
    expected = seed(engine)
    statements = []

    def capture(_connection, _cursor, sql, params, *_args):
        statements.append((sql, params))

    event.listen(engine, "before_cursor_execute", capture)
    try:
        response = client.get("/api/work-orders", params={"page": 2, "page_size": 10})
    finally:
        event.remove(engine, "before_cursor_execute", capture)
    assert response.status_code == 200
    result = response.json()
    assert (result["total"], result["page"], result["page_size"]) == (105, 2, 10)
    assert len(result["items"]) == 10
    selects = [(sql, params) for sql, params in statements if "FROM wol_work_orders" in sql]
    assert len(selects) == 2  # One COUNT and one page, no N+1 or in-memory pagination.
    page_sql, params = next(item for item in selects if "count(" not in item[0].lower())
    assert "LIMIT" in page_sql and "OFFSET" in page_sql
    assert params[-2:] == (10, 10)
    assert "description" not in page_sql and "wol_status_history" not in page_sql

    for field in ("created_at", "priority"):
        for direction in ("asc", "desc"):
            ordered = sorted(
                expected, key=lambda row: (row[field], row["id"]), reverse=direction == "desc"
            )
            actual = []
            for page in range(1, 5):
                response = client.get(
                    "/api/work-orders",
                    params={
                        "page": page,
                        "page_size": 30,
                        "sort_by": field,
                        "sort_order": direction,
                    },
                )
                assert response.status_code == 200
                result = response.json()
                assert result["total"] == 105 and len(result["items"]) <= 30
                assert all("status_history" not in row for row in result["items"])
                actual.extend(row["id"] for row in result["items"])
            assert actual == [row["id"] for row in ordered]
            assert (
                len(set(actual)) == 105
            )  # Equal priorities/timestamps do not repeat across pages.
    default = client.get("/api/work-orders").json()
    assert default["page_size"] == 20 and len(default["items"]) == 20
    assert len(client.get("/api/work-orders", params={"page_size": 100}).json()["items"]) == 100
    for page in (12, 2_147_483_647):
        assert client.get("/api/work-orders", params={"page": page, "page_size": 10}).json() == {
            "items": [],
            "total": 105,
            "page": page,
            "page_size": 10,
        }


def test_filtered_total_and_pages_remain_within_user_scope(client, engine):
    seed(engine, 12)
    with Session(engine) as db:
        owner = db.scalar(select(User))
        owner.role = "USER"
        other = User(username="other-owner", role="USER", password_hash=owner.password_hash)
        db.add(other)
        db.flush()
        db.add(
            WorkOrder(
                title="page-test-secret",
                description="private",
                requester_name="other",
                creator_id=other.id,
                priority=3,
            )
        )
        db.commit()
    for field in ("created_at", "priority"):
        for direction in ("asc", "desc"):
            params = {
                "q": "page-test",
                "status": "pending",
                "page_size": 2,
                "sort_by": field,
                "sort_order": direction,
            }
            ids = []
            for page in range(1, 4):
                result = client.get("/api/work-orders", params=params | {"page": page}).json()
                assert result["total"] == 6 and len(result["items"]) == 2
                assert all(row["title"] != "page-test-secret" for row in result["items"])
                ids.extend(row["id"] for row in result["items"])
            assert len(set(ids)) == 6
    assert client.get("/api/work-orders", params={"q": "no matches"}).json()["total"] == 0


def test_invalid_pagination_sort_and_priority_return_422(client):
    queries = (
        [{"page": value} for value in (0, -1, "", "abc", "1.5", "true", 2_147_483_648, "9" * 100)]
        + [{"page_size": value} for value in (0, -1, 101, "", "abc", "1.5", "9" * 100)]
        + [
            {"sort_by": value}
            for value in ("", "title", "__dict__", "created_at; DROP TABLE wol_users")
        ]
        + [{"sort_order": value} for value in ("", "ASC", "wrong", "desc;--")]
    )
    for params in queries:
        response = client.get("/api/work-orders", params=params)
        assert response.status_code == 422, params
        assert response.json()["detail"][0]["loc"] == ["query", next(iter(params))]
        assert "input" not in response.json()["detail"][0]
    payload = {
        "title": "priority validation",
        "description": "isolated test",
        "requester_name": "test",
    }
    for priority in (0, 4, -1, None, "high", "2", True, 1.5, 2.0):
        response = client.post("/api/work-orders", json=payload | {"priority": priority})
        assert response.status_code == 422, priority
    assert client.get("/api/work-orders").json()["total"] == 0
    for priority in (1, 2, 3):
        response = client.post("/api/work-orders", json=payload | {"priority": priority})
        assert response.status_code == 201 and response.json()["priority"] == priority
        assert (
            client.get(f"/api/work-orders/{response.json()['id']}").json()["priority"] == priority
        )
    assert client.post("/api/work-orders", json=payload).json()["priority"] == 2
