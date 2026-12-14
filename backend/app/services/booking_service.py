from datetime import UTC

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.models import BookingStatus, TableBooking, User
from app.repositories.booking_repo import BookingRepository
from app.schemas.booking_admin import BookingCreateRequest, BookingOut


class BookingService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.repo = BookingRepository(db)

    async def create_booking(
        self,
        data: BookingCreateRequest,
        user: User | None = None,
    ) -> BookingOut:
        settings = get_settings()
        booking_dt = data.booking_datetime
        if booking_dt.tzinfo is None:
            booking_dt = booking_dt.replace(tzinfo=UTC)

        # Validate working hours
        hour = booking_dt.hour
        if hour < settings.cafe_open_hour or hour >= settings.cafe_close_hour:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Бронирование доступно только в рабочие часы кофейни: "
                    f"с {settings.cafe_open_hour:02d}:00 до {settings.cafe_close_hour:02d}:00"
                ),
            )

        # Validate seat capacity in ±2 hour window
        booked_seats = await self.repo.get_booked_seats_in_window(booking_dt)
        if booked_seats + data.guests_count > settings.cafe_max_seats_per_slot:
            available = max(0, settings.cafe_max_seats_per_slot - booked_seats)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Недостаточно свободных мест на выбранное время. Доступно мест: {available}"
                ),
            )

        booking = TableBooking(
            user_id=user.id if user else None,
            guest_name=data.guest_name.strip(),
            guest_phone=data.guest_phone,
            guests_count=data.guests_count,
            booking_datetime=booking_dt,
            status=BookingStatus.PENDING,
            comment=data.comment.strip() if data.comment else None,
        )
        await self.repo.create(booking)
        await self.db.commit()
        await self.db.refresh(booking)
        return BookingOut.model_validate(booking)

    async def list_user_bookings(self, user: User) -> list[BookingOut]:
        bookings = await self.repo.list_by_user(user.id)
        return [BookingOut.model_validate(b) for b in bookings]

    async def list_all_bookings(self) -> list[BookingOut]:
        bookings = await self.repo.list_all()
        return [BookingOut.model_validate(b) for b in bookings]

    async def update_status(self, booking_id: int, new_status: BookingStatus) -> BookingOut:
        booking = await self.repo.get_by_id(booking_id)
        if booking is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Бронь не найдена")
        booking.status = new_status
        await self.db.commit()
        await self.db.refresh(booking)
        return BookingOut.model_validate(booking)
