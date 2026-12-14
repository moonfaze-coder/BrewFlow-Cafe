from datetime import datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.enums import DeliveryType, OrderStatus


class CartItemInput(BaseModel):
    product_id: int = Field(..., gt=0)
    quantity: int = Field(..., ge=1, le=50)
    modifier_ids: list[int] = Field(default_factory=list)


class OrderCalculateRequest(BaseModel):
    items: list[CartItemInput] = Field(..., min_length=1)
    promo_code: str | None = Field(default=None, max_length=64)
    bonus_to_spend: int = Field(default=0, ge=0)


class CalculatedItemOut(BaseModel):
    product_id: int
    product_name: str
    quantity: int
    unit_price: Decimal
    line_total: Decimal
    selected_modifiers: list[dict[str, Any]]


class OrderCalculateResponse(BaseModel):
    items: list[CalculatedItemOut]
    subtotal: Decimal
    discount_amount: Decimal
    promo_code_applied: str | None = None
    max_bonus_allowed: int
    bonus_spent: Decimal
    total_amount: Decimal
    estimated_cashback: int


class OrderCreateRequest(OrderCalculateRequest):
    delivery_type: DeliveryType
    delivery_address: str | None = Field(default=None, max_length=500)
    pickup_time: str | None = Field(default=None, max_length=64)
    comment: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def validate_delivery_fields(self) -> "OrderCreateRequest":
        if self.delivery_type == DeliveryType.DELIVERY and not (
            self.delivery_address and self.delivery_address.strip()
        ):
            raise ValueError("Для доставки необходимо указать адрес")
        return self


class OrderItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int
    product_name_snapshot: str
    quantity: int
    unit_price: Decimal
    selected_modifiers: list[dict[str, Any]]


class OrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    order_number: str
    user_id: int
    delivery_type: DeliveryType
    delivery_address: str | None
    pickup_time: str | None
    status: OrderStatus
    subtotal: Decimal
    discount_amount: Decimal
    bonus_spent: Decimal
    total_amount: Decimal
    comment: str | None
    created_at: datetime
    items: list[OrderItemOut] = Field(default_factory=list)


class OrderAdminOut(OrderOut):
    customer_name: str | None = None
    customer_phone: str | None = None


class PaginatedOrdersOut(BaseModel):
    items: list[OrderOut]
    total: int
    page: int
    page_size: int


class OrderStatusUpdateRequest(BaseModel):
    status: OrderStatus
