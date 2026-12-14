import random
from collections import defaultdict
from datetime import UTC, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.redis import BARISTA_ORDERS_CHANNEL, order_channel, redis_manager
from app.models import (
    BonusReason,
    BonusTransaction,
    Order,
    OrderItem,
    OrderStatus,
    PromoCode,
    User,
)
from app.repositories.menu_repo import MenuRepository
from app.repositories.order_repo import OrderRepository
from app.repositories.user_repo import UserRepository
from app.schemas.booking_admin import DailySalesPoint, DashboardOut, TopProductStat
from app.schemas.order import (
    CalculatedItemOut,
    OrderAdminOut,
    OrderCalculateRequest,
    OrderCalculateResponse,
    OrderCreateRequest,
    OrderOut,
    PaginatedOrdersOut,
)

MAX_BONUS_SHARE = Decimal("0.30")
CASHBACK_RATE = Decimal("0.05")
TWO_PLACES = Decimal("0.01")


def _quantize(value: Decimal) -> Decimal:
    return value.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


class OrderService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.order_repo = OrderRepository(db)
        self.menu_repo = MenuRepository(db)
        self.user_repo = UserRepository(db)

    async def _validate_promo(self, code: str, subtotal: Decimal) -> PromoCode:
        promo = await self.order_repo.get_promo_by_code(code)
        if promo is None or not promo.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Промокод не найден или неактивен",
            )
        if promo.expires_at is not None:
            expires_at = promo.expires_at
            if expires_at.tzinfo is None:
                expires_at = expires_at.replace(tzinfo=UTC)
            if expires_at < datetime.now(UTC):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Срок действия промокода истёк",
                )
        if promo.used_count >= promo.max_uses:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Лимит использований промокода исчерпан",
            )
        if subtotal < promo.min_order_amount:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Минимальная сумма заказа для промокода: {promo.min_order_amount} ₽",
            )
        return promo

    async def _compute_cart(
        self,
        user: User,
        data: OrderCalculateRequest,
    ) -> tuple[OrderCalculateResponse, PromoCode | None]:
        product_ids = list({item.product_id for item in data.items})
        products_map = await self.menu_repo.get_products_by_ids(product_ids)

        calculated_items: list[CalculatedItemOut] = []
        subtotal = Decimal("0.00")

        for item in data.items:
            product = products_map.get(item.product_id)
            if product is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Товар #{item.product_id} не найден",
                )
            if not product.is_available:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Позиция «{product.name}» находится в стоп-листе и временно недоступна",
                )

            mod_map = {m.id: m for m in product.modifiers}
            selected_mods_list = []
            mods_delta = Decimal("0.00")

            for mod_id in item.modifier_ids:
                mod = mod_map.get(mod_id)
                if mod is None:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=f"Модификатор #{mod_id} не относится к товару «{product.name}»",
                    )
                mods_delta += Decimal(mod.price_delta)
                selected_mods_list.append(
                    {
                        "id": mod.id,
                        "group_name": mod.group_name,
                        "name": mod.name,
                        "price_delta": str(_quantize(Decimal(mod.price_delta))),
                    }
                )

            unit_price = _quantize(Decimal(product.base_price) + mods_delta)
            line_total = _quantize(unit_price * item.quantity)
            subtotal += line_total

            calculated_items.append(
                CalculatedItemOut(
                    product_id=product.id,
                    product_name=product.name,
                    quantity=item.quantity,
                    unit_price=unit_price,
                    line_total=line_total,
                    selected_modifiers=selected_mods_list,
                )
            )

        subtotal = _quantize(subtotal)
        discount_amount = Decimal("0.00")
        promo_applied: PromoCode | None = None

        if data.promo_code and data.promo_code.strip():
            promo_applied = await self._validate_promo(data.promo_code, subtotal)
            discount_amount = _quantize(
                subtotal * Decimal(promo_applied.discount_percent) / Decimal("100")
            )

        after_discount = max(Decimal("0.00"), subtotal - discount_amount)
        max_bonus_by_check = int(
            (after_discount * MAX_BONUS_SHARE).to_integral_value(rounding=ROUND_HALF_UP)
        )
        max_bonus_allowed = max(0, min(user.bonus_balance, max_bonus_by_check))

        if data.bonus_to_spend > max_bonus_allowed:
            bonus_to_use = max_bonus_allowed
        else:
            bonus_to_use = data.bonus_to_spend

        bonus_spent = _quantize(Decimal(bonus_to_use))
        total_amount = _quantize(max(Decimal("0.00"), after_discount - bonus_spent))
        estimated_cashback = int(
            (total_amount * CASHBACK_RATE).to_integral_value(rounding=ROUND_HALF_UP)
        )

        response = OrderCalculateResponse(
            items=calculated_items,
            subtotal=subtotal,
            discount_amount=discount_amount,
            promo_code_applied=promo_applied.code if promo_applied else None,
            max_bonus_allowed=max_bonus_allowed,
            bonus_spent=bonus_spent,
            total_amount=total_amount,
            estimated_cashback=estimated_cashback,
        )
        return response, promo_applied

    async def calculate(self, user: User, data: OrderCalculateRequest) -> OrderCalculateResponse:
        calc, _ = await self._compute_cart(user, data)
        return calc

    async def create_order(self, user: User, data: OrderCreateRequest) -> OrderOut:
        calc, promo = await self._compute_cart(user, data)

        # Refresh user inside transaction for accurate bonus_balance
        db_user = await self.user_repo.get_by_id(user.id)
        if db_user is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Пользователь не найден"
            )

        bonus_int = int(calc.bonus_spent)
        if bonus_int > db_user.bonus_balance:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Недостаточно бонусных баллов на счёте",
            )

        existing_count = await self.order_repo.count_all_orders()
        order_number = f"#BF-{1001 + existing_count}-{random.randint(10, 99)}"

        order = Order(
            order_number=order_number,
            user_id=db_user.id,
            delivery_type=data.delivery_type,
            delivery_address=data.delivery_address.strip() if data.delivery_address else None,
            pickup_time=data.pickup_time.strip() if data.pickup_time else None,
            status=OrderStatus.PENDING,
            subtotal=calc.subtotal,
            discount_amount=calc.discount_amount,
            bonus_spent=calc.bonus_spent,
            total_amount=calc.total_amount,
            comment=data.comment.strip() if data.comment else None,
        )
        self.db.add(order)
        await self.db.flush()

        for calc_item in calc.items:
            self.db.add(
                OrderItem(
                    order_id=order.id,
                    product_id=calc_item.product_id,
                    product_name_snapshot=calc_item.product_name,
                    quantity=calc_item.quantity,
                    unit_price=calc_item.unit_price,
                    selected_modifiers=calc_item.selected_modifiers,
                )
            )

        if bonus_int > 0:
            db_user.bonus_balance -= bonus_int
            self.db.add(
                BonusTransaction(
                    user_id=db_user.id,
                    order_id=order.id,
                    amount=-bonus_int,
                    reason=BonusReason.ORDER_PAYMENT,
                )
            )

        if promo is not None:
            promo.used_count += 1

        await self.db.commit()
        created = await self.order_repo.get_by_id(order.id)
        order_out = OrderOut.model_validate(created)

        event_payload = {
            "event": "order_created",
            "order_id": str(order.id),
            "order_number": order.order_number,
            "status": order.status.value,
            "total_amount": str(order.total_amount),
        }
        await redis_manager.publish(BARISTA_ORDERS_CHANNEL, event_payload)
        await redis_manager.publish(order_channel(str(order.id)), event_payload)

        return order_out

    async def get_my_orders(
        self,
        user: User,
        page: int = 1,
        page_size: int = 10,
    ) -> PaginatedOrdersOut:
        orders, total = await self.order_repo.list_user_orders(
            user.id, page=page, page_size=page_size
        )
        return PaginatedOrdersOut(
            items=[OrderOut.model_validate(o) for o in orders],
            total=total,
            page=page,
            page_size=page_size,
        )

    async def list_admin_orders(self) -> list[OrderAdminOut]:
        orders = await self.order_repo.list_admin_orders()
        result: list[OrderAdminOut] = []
        for order in orders:
            base = OrderOut.model_validate(order)
            result.append(
                OrderAdminOut(
                    **base.model_dump(),
                    customer_name=order.user.name if order.user else None,
                    customer_phone=order.user.phone if order.user else None,
                )
            )
        return result

    async def update_order_status(self, order_id: UUID, new_status: OrderStatus) -> OrderAdminOut:
        order = await self.order_repo.get_by_id(order_id)
        if order is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Заказ не найден")

        order.status = new_status

        if new_status == OrderStatus.COMPLETED:
            already_awarded = await self.order_repo.has_cashback_transaction(order.id)
            if not already_awarded:
                cashback = int(
                    (Decimal(order.total_amount) * CASHBACK_RATE).to_integral_value(
                        rounding=ROUND_HALF_UP
                    )
                )
                if cashback > 0 and order.user is not None:
                    order.user.bonus_balance += cashback
                    self.db.add(
                        BonusTransaction(
                            user_id=order.user_id,
                            order_id=order.id,
                            amount=cashback,
                            reason=BonusReason.ORDER_CASHBACK,
                        )
                    )

        await self.db.commit()
        updated = await self.order_repo.get_by_id(order_id)
        assert updated is not None

        event_payload = {
            "event": "order_status_updated",
            "order_id": str(updated.id),
            "order_number": updated.order_number,
            "status": updated.status.value,
            "updated_at": datetime.now(UTC).isoformat(),
        }
        await redis_manager.publish(order_channel(str(updated.id)), event_payload)
        await redis_manager.publish(BARISTA_ORDERS_CHANNEL, event_payload)

        base = OrderOut.model_validate(updated)
        return OrderAdminOut(
            **base.model_dump(),
            customer_name=updated.user.name if updated.user else None,
            customer_phone=updated.user.phone if updated.user else None,
        )

    async def get_dashboard(self, period: str = "week") -> DashboardOut:
        days_map = {"day": 1, "week": 7, "month": 30}
        days = days_map.get(period, 7)
        now = datetime.now(UTC)
        since = (now - timedelta(days=days - 1)).replace(hour=0, minute=0, second=0, microsecond=0)

        orders = await self.order_repo.get_orders_in_period(since)
        revenue = _quantize(sum((Decimal(o.total_amount) for o in orders), Decimal("0.00")))
        orders_count = len(orders)
        average_check = (
            _quantize(revenue / Decimal(orders_count)) if orders_count > 0 else Decimal("0.00")
        )

        # Daily sales chart series
        buckets: dict[str, list[Decimal]] = defaultdict(list)
        for i in range(days):
            day_str = (since + timedelta(days=i)).strftime("%Y-%m-%d")
            buckets[day_str] = []

        for order in orders:
            day_str = order.created_at.strftime("%Y-%m-%d")
            if day_str in buckets:
                buckets[day_str].append(Decimal(order.total_amount))

        daily_sales = [
            DailySalesPoint(
                date=day_str,
                revenue=_quantize(sum(amounts, Decimal("0.00"))),
                orders_count=len(amounts),
            )
            for day_str, amounts in sorted(buckets.items())
        ]

        top_rows = await self.order_repo.get_top_products_in_period(since, limit=5)
        top_products = [
            TopProductStat(
                product_id=pid,
                product_name=pname,
                quantity_sold=qty,
                revenue=_quantize(Decimal(str(rev))),
            )
            for pid, pname, qty, rev in top_rows
        ]

        return DashboardOut(
            period=period,
            revenue=revenue,
            orders_count=orders_count,
            average_check=average_check,
            top_products=top_products,
            daily_sales=daily_sales,
        )
