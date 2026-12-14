from datetime import datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import BookingStatus, TableBooking


class BookingRepository:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def get_booked_seats_in_window(
        self,
        booking_datetime: datetime,
        window_hours: int = 2,
    ) -> int:
        start = booking_datetime - timedelta(hours=window_hours)
        end = booking_datetime + timedelta(hours=window_hours)
        stmt = select(func.coalesce(func.sum(TableBooking.guests_count), 0)).where(
            TableBooking.booking_datetime >= start,
            TableBooking.booking_datetime <= end,
            TableBooking.status.in_([BookingStatus.PENDING, BookingStatus.CONFIRMED]),
        )
        result = await self.db.execute(stmt)
        return int(result.scalar_one())

    async def create(self, booking: TableBooking) -> TableBooking:
        self.db.add(booking)
        await self.db.flush()
        return booking

    async def get_by_id(self, booking_id: int) -> TableBooking | None:
        return await self.db.get(TableBooking, booking_id)

    async def list_by_user(self, user_id: int) -> list[TableBooking]:
        stmt = (
            select(TableBooking)
            .where(TableBooking.user_id == user_id)
            .order_by(TableBooking.booking_datetime.desc())
        )
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def list_all(self, limit: int = 100) -> list[TableBooking]:
        stmt = select(TableBooking).order_by(TableBooking.booking_datetime.desc()).limit(limit)
        result = await self.db.execute(stmt)
        return list(result.scalars().all())
