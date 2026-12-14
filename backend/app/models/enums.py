import enum


class UserRole(enum.StrEnum):
    CUSTOMER = "customer"
    BARISTA = "barista"
    ADMIN = "admin"


class DeliveryType(enum.StrEnum):
    PICKUP = "pickup"
    DELIVERY = "delivery"


class OrderStatus(enum.StrEnum):
    PENDING = "pending"
    ACCEPTED = "accepted"
    PREPARING = "preparing"
    READY = "ready"
    COMPLETED = "completed"
    CANCELED = "canceled"


class BonusReason(enum.StrEnum):
    ORDER_CASHBACK = "order_cashback"
    ORDER_PAYMENT = "order_payment"
    WELCOME_BONUS = "welcome_bonus"


class BookingStatus(enum.StrEnum):
    PENDING = "pending"
    CONFIRMED = "confirmed"
    CANCELED = "canceled"
