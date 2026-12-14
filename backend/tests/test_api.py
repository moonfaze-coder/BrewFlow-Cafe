from decimal import Decimal

import pytest
from httpx import AsyncClient

from tests.conftest import FakeRedisClient


async def _login(client: AsyncClient, phone: str, password: str) -> dict[str, str]:
    resp = await client.post("/api/v1/auth/login", json={"phone": phone, "password": password})
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.asyncio
async def test_1_register_grants_welcome_bonus_and_jwt(client: AsyncClient) -> None:
    resp = await client.post(
        "/api/v1/auth/register",
        json={
            "phone": "+79991112233",
            "password": "securepassword",
            "name": "Елена",
            "email": "elena@example.com",
        },
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["access_token"]
    assert data["refresh_token"]
    assert data["user"]["bonus_balance"] == 100
    assert data["user"]["role"] == "customer"

    me = await client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {data['access_token']}"},
    )
    assert me.status_code == 200
    assert len(me.json()["bonus_transactions"]) == 1
    assert me.json()["bonus_transactions"][0]["reason"] == "welcome_bonus"


@pytest.mark.asyncio
async def test_2_menu_calculation_with_modifiers(client: AsyncClient) -> None:
    headers = await _login(client, "+79990000003", "guest123")
    menu_resp = await client.get("/api/v1/menu")
    assert menu_resp.status_code == 200
    categories = menu_resp.json()
    assert len(categories) == 4

    cappuccino = categories[0]["products"][0]
    size_l = next(m for m in cappuccino["modifiers"] if "L (" in m["name"])
    oat_milk = next(m for m in cappuccino["modifiers"] if m["name"] == "Овсяное")

    calc_resp = await client.post(
        "/api/v1/orders/calculate",
        headers=headers,
        json={
            "items": [
                {
                    "product_id": cappuccino["id"],
                    "quantity": 2,
                    "modifier_ids": [size_l["id"], oat_milk["id"]],
                }
            ],
            "bonus_to_spend": 0,
        },
    )
    assert calc_resp.status_code == 200
    calc = calc_resp.json()
    expected_unit = (
        Decimal(cappuccino["base_price"])
        + Decimal(size_l["price_delta"])
        + Decimal(oat_milk["price_delta"])
    )
    assert Decimal(calc["subtotal"]) == expected_unit * 2
    assert Decimal(calc["total_amount"]) == expected_unit * 2


@pytest.mark.asyncio
async def test_3_promo_code_coffee15_applies_discount(client: AsyncClient) -> None:
    headers = await _login(client, "+79990000003", "guest123")
    menu = (await client.get("/api/v1/menu")).json()
    product = menu[0]["products"][0]  # 260 RUB

    calc_resp = await client.post(
        "/api/v1/orders/calculate",
        headers=headers,
        json={
            "items": [{"product_id": product["id"], "quantity": 2, "modifier_ids": []}],
            "promo_code": "coffee15",
            "bonus_to_spend": 0,
        },
    )
    assert calc_resp.status_code == 200
    calc = calc_resp.json()
    assert calc["promo_code_applied"] == "COFFEE15"
    assert Decimal(calc["subtotal"]) == Decimal("520.00")
    assert Decimal(calc["discount_amount"]) == Decimal("78.00")
    assert Decimal(calc["total_amount"]) == Decimal("442.00")


@pytest.mark.asyncio
async def test_4_stop_list_blocks_order_and_invalidates_redis(
    client: AsyncClient,
    fake_redis: FakeRedisClient,
) -> None:
    barista_headers = await _login(client, "+79990000002", "barista123")
    customer_headers = await _login(client, "+79990000003", "guest123")

    # Populate Redis cache
    menu = (await client.get("/api/v1/menu")).json()
    assert "menu:all" in fake_redis.store
    product = menu[0]["products"][0]

    # Put product into stop-list
    stop_resp = await client.patch(
        f"/api/v1/admin/products/{product['id']}/stop-list",
        headers=barista_headers,
        json={"is_available": False},
    )
    assert stop_resp.status_code == 200
    assert stop_resp.json()["is_available"] is False
    assert "menu:all" not in fake_redis.store

    # Ordering stop-listed product must fail
    order_resp = await client.post(
        "/api/v1/orders",
        headers=customer_headers,
        json={
            "items": [{"product_id": product["id"], "quantity": 1, "modifier_ids": []}],
            "bonus_to_spend": 0,
            "delivery_type": "pickup",
            "pickup_time": "Через 15 мин",
        },
    )
    assert order_resp.status_code == 400
    assert "стоп-лист" in order_resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_5_bonus_spending_cap_and_cashback_on_completion(
    client: AsyncClient,
    fake_redis: FakeRedisClient,
) -> None:
    customer_headers = await _login(client, "+79990000003", "guest123")
    barista_headers = await _login(client, "+79990000002", "barista123")

    menu = (await client.get("/api/v1/menu")).json()
    product = menu[0]["products"][0]  # 260 RUB -> 30% cap = 78 RUB

    order_resp = await client.post(
        "/api/v1/orders",
        headers=customer_headers,
        json={
            "items": [{"product_id": product["id"], "quantity": 1, "modifier_ids": []}],
            "bonus_to_spend": 100,  # exceeds 30% cap (78), so capped at 78
            "delivery_type": "pickup",
            "pickup_time": "Скоро",
        },
    )
    assert order_resp.status_code == 201
    order = order_resp.json()
    assert Decimal(order["bonus_spent"]) == Decimal("78.00")
    assert Decimal(order["total_amount"]) == Decimal("182.00")
    assert any(ch == "orders:barista" for ch, _ in fake_redis.published)

    # Check deducted balance: 100 - 78 = 22
    me_after_order = (await client.get("/api/v1/auth/me", headers=customer_headers)).json()
    assert me_after_order["bonus_balance"] == 22

    # Barista marks order completed -> awards 5% cashback of 182 = 9
    status_resp = await client.patch(
        f"/api/v1/admin/orders/{order['id']}/status",
        headers=barista_headers,
        json={"status": "completed"},
    )
    assert status_resp.status_code == 200
    assert status_resp.json()["status"] == "completed"

    me_after_complete = (await client.get("/api/v1/auth/me", headers=customer_headers)).json()
    assert me_after_complete["bonus_balance"] == 31  # 22 + 9


@pytest.mark.asyncio
async def test_6_booking_validates_working_hours(client: AsyncClient) -> None:
    # Outside working hours (03:00)
    bad_resp = await client.post(
        "/api/v1/bookings",
        json={
            "guest_name": "Ольга",
            "guest_phone": "+79995554433",
            "guests_count": 2,
            "booking_datetime": "2026-12-20T03:00:00Z",
            "comment": "У окна",
        },
    )
    assert bad_resp.status_code == 400

    # Valid working hours (14:00)
    ok_resp = await client.post(
        "/api/v1/bookings",
        json={
            "guest_name": "Ольга",
            "guest_phone": "+79995554433",
            "guests_count": 4,
            "booking_datetime": "2026-12-20T14:00:00Z",
            "comment": "У окна",
        },
    )
    assert ok_resp.status_code == 201
    assert ok_resp.json()["guests_count"] == 4
    assert ok_resp.json()["status"] == "pending"


@pytest.mark.asyncio
async def test_7_booking_validates_seat_capacity(client: AsyncClient) -> None:
    # Book 20 + 20 = 40 seats (max capacity)
    for idx in range(2):
        r = await client.post(
            "/api/v1/bookings",
            json={
                "guest_name": f"Компания {idx}",
                "guest_phone": f"+7999000112{idx}",
                "guests_count": 20,
                "booking_datetime": "2026-12-25T15:00:00Z",
            },
        )
        assert r.status_code == 201

    # Next booking for 2 guests in the same window must be rejected
    overflow = await client.post(
        "/api/v1/bookings",
        json={
            "guest_name": "Опоздавший",
            "guest_phone": "+79990001199",
            "guests_count": 2,
            "booking_datetime": "2026-12-25T15:30:00Z",
        },
    )
    assert overflow.status_code == 400
    assert "свободных мест" in overflow.json()["detail"].lower()


@pytest.mark.asyncio
async def test_8_nocode_cms_settings_and_dashboard(client: AsyncClient) -> None:
    admin_headers = await _login(client, "+79990000001", "admin123")

    put_resp = await client.put(
        "/api/v1/admin/settings",
        headers=admin_headers,
        json={"settings": {"cafe_name": "BrewFlow Roastery", "address": "ул. Арбат, 10"}},
    )
    assert put_resp.status_code == 200
    assert put_resp.json()["cafe_name"] == "BrewFlow Roastery"

    public_settings = (await client.get("/api/v1/settings")).json()
    assert public_settings["cafe_name"] == "BrewFlow Roastery"
    assert public_settings["address"] == "ул. Арбат, 10"

    dash = await client.get("/api/v1/admin/dashboard?period=week", headers=admin_headers)
    assert dash.status_code == 200
    dash_data = dash.json()
    assert dash_data["period"] == "week"
    assert len(dash_data["daily_sales"]) == 7
