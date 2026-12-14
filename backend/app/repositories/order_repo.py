from datetime import datetime
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import BonusReason, BonusTransaction, Order, OrderItem, OrderStatus, PromoCode


class OrderRepository:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def get_by_id(self, order_id: UUID) -> Order | None:
        stmt = (
            select(Order)
            .where(Order.id == order_id)
            .options(selectinload(Order.items), selectinload(Order.user))
        )
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none()

    async def get_promo_by_code(self, code: str) -> PromoCode | None:
        stmt = select(PromoCode).where(func.upper(PromoCode.code) == code.strip().upper())
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none()

    async def get_all_promo_codes(self) -> list[PromoCode]:
        stmt = select(PromoCode).order_by(PromoCode.id.desc())
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def count_all_orders(self) -> int:
        result = await self.db.execute(select(func.count(Order.id)))
        return int(result.scalar_one())

    async def list_user_orders(
        self,
        user_id: int,
        page: int = 1,
        page_size: int = 10,
    ) -> tuple[list[Order], int]:
        count_stmt = select(func.count(Order.id)).where(Order.user_id == user_id)
        total = int((await self.db.execute(count_stmt)).scalar_one())

        stmt = (
            select(Order)
            .where(Order.user_id == user_id)
            .options(selectinload(Order.items))
            .order_by(Order.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        result = await self.db.execute(stmt)
        return list(result.scalars().all()), total

    async def list_admin_orders(self, limit: int = 100) -> list[Order]:
        stmt = (
            select(Order)
            .options(selectinload(Order.items), selectinload(Order.user))
            .order_by(Order.created_at.desc())
            .limit(limit)
        )
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def has_cashback_transaction(self, order_id: UUID) -> bool:
        stmt = select(BonusTransaction.id).where(
            BonusTransaction.order_id == order_id,
            BonusTransaction.reason == BonusReason.ORDER_CASHBACK,
        )
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none() is not None

    async def get_orders_in_period(self, since: datetime) -> list[Order]:
        stmt = (
            select(Order)
            .where(
                Order.created_at >= since,
                Order.status != OrderStatus.CANCELED,
            )
            .options(selectinload(Order.items))
            .order_by(Order.created_at.asc())
        )
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def get_top_products_in_period(
        self,
        since: datetime,
        limit: int = 5,
    ) -> list[tuple[int, str, int, object]]:
        stmt = (
            select(
                OrderItem.product_id,
                OrderItem.product_name_snapshot,
                func.sum(OrderItem.quantity).label("qty"),
                func.sum(OrderItem.quantity * OrderItem.unit_price).label("rev"),
            )
            .join(Order, Order.id == OrderItem.order_id)
            .where(
                Order.created_at >= since,
                Order.status != OrderStatus.CANCELED,
            )
            .group_by(OrderItem.product_id, OrderItem.product_name_snapshot)
            .order_by(func.sum(OrderItem.quantity).desc())
            .limit(limit)
        )
        result = await self.db.execute(stmt)
        return [(row[0], row[1], int(row[2]), row[3]) for row in result.all()]
