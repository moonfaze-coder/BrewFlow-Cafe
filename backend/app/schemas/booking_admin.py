from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.enums import BookingStatus
from app.schemas.auth import normalize_phone


class BookingCreateRequest(BaseModel):
    guest_name: str = Field(..., min_length=2, max_length=120)
    guest_phone: str = Field(..., min_length=10, max_length=25)
    guests_count: int = Field(..., ge=1, le=20)
    booking_datetime: datetime
    comment: str | None = Field(default=None, max_length=500)

    @field_validator("guest_phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        return normalize_phone(v)


class BookingStatusUpdateRequest(BaseModel):
    status: BookingStatus


class BookingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int | None
    guest_name: str
    guest_phone: str
    guests_count: int
    booking_datetime: datetime
    status: BookingStatus
    comment: str | None
    created_at: datetime


class PromoCodeCreateRequest(BaseModel):
    code: str = Field(..., min_length=2, max_length=64)
    discount_percent: int = Field(..., ge=1, le=90)
    min_order_amount: Decimal = Field(
        default=Decimal("0.00"), ge=0, max_digits=10, decimal_places=2
    )
    max_uses: int = Field(default=100, ge=1)
    expires_at: datetime | None = None
    is_active: bool = True

    @field_validator("code")
    @classmethod
    def normalize_code(cls, v: str) -> str:
        return v.strip().upper()


class PromoCodeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    discount_percent: int
    min_order_amount: Decimal
    max_uses: int
    used_count: int
    expires_at: datetime | None
    is_active: bool


class SiteSettingsUpdateRequest(BaseModel):
    settings: dict[str, str] = Field(..., min_length=1)


class TopProductStat(BaseModel):
    product_id: int
    product_name: str
    quantity_sold: int
    revenue: Decimal


class DailySalesPoint(BaseModel):
    date: str
    revenue: Decimal
    orders_count: int


class DashboardOut(BaseModel):
    period: str
    revenue: Decimal
    orders_count: int
    average_check: Decimal
    top_products: list[TopProductStat]
    daily_sales: list[DailySalesPoint]
