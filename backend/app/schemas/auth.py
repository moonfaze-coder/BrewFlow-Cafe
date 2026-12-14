import re
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models.enums import BonusReason, UserRole

PHONE_REGEX = re.compile(r"^\+?[0-9\s\-\(\)]{10,20}$")


def normalize_phone(value: str) -> str:
    cleaned = value.strip()
    if not PHONE_REGEX.match(cleaned):
        raise ValueError("Некорректный формат номера телефона")
    digits = re.sub(r"\D", "", cleaned)
    if len(digits) == 11 and digits.startswith("8"):
        digits = "7" + digits[1:]
    if len(digits) < 10 or len(digits) > 15:
        raise ValueError("Номер телефона должен содержать от 10 до 15 цифр")
    return f"+{digits}"


class RegisterRequest(BaseModel):
    phone: str = Field(..., min_length=10, max_length=25)
    password: str = Field(..., min_length=6, max_length=128)
    name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr | None = None

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        return normalize_phone(v)


class LoginRequest(BaseModel):
    phone: str = Field(..., min_length=10, max_length=25)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        return normalize_phone(v)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(..., min_length=10)


class BonusTransactionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: str | None = None
    amount: int
    reason: BonusReason
    created_at: datetime

    @field_validator("order_id", mode="before")
    @classmethod
    def stringify_order_id(cls, v: object) -> str | None:
        return str(v) if v is not None else None


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    phone: str
    email: str | None
    name: str
    role: UserRole
    bonus_balance: int
    created_at: datetime


class UserProfileOut(UserOut):
    bonus_transactions: list[BonusTransactionOut] = Field(default_factory=list)


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserOut
