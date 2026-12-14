import uuid
from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import require_roles
from app.models import PromoCode, User, UserRole
from app.repositories.order_repo import OrderRepository
from app.schemas.booking_admin import (
    BookingOut,
    BookingStatusUpdateRequest,
    DashboardOut,
    PromoCodeCreateRequest,
    PromoCodeOut,
    SiteSettingsUpdateRequest,
)
from app.schemas.menu import (
    CategoryCreate,
    CategoryOut,
    CategoryUpdate,
    ProductCreate,
    ProductOut,
    ProductUpdate,
    StopListUpdate,
)
from app.schemas.order import OrderAdminOut, OrderStatusUpdateRequest
from app.services.booking_service import BookingService
from app.services.menu_service import MenuService
from app.services.order_service import OrderService
from app.services.settings_service import SettingsService

router = APIRouter(prefix="/admin", tags=["Admin & Barista"])

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024

barista_or_admin = require_roles(UserRole.BARISTA, UserRole.ADMIN)
admin_only = require_roles(UserRole.ADMIN)


# --- Orders (Barista / Admin) ---
@router.get("/orders", response_model=list[OrderAdminOut])
async def list_orders(
    _: User = Depends(barista_or_admin),
    db: AsyncSession = Depends(get_db),
) -> list[OrderAdminOut]:
    return await OrderService(db).list_admin_orders()


@router.patch("/orders/{order_id}/status", response_model=OrderAdminOut)
async def update_order_status(
    order_id: UUID,
    payload: OrderStatusUpdateRequest,
    _: User = Depends(barista_or_admin),
    db: AsyncSession = Depends(get_db),
) -> OrderAdminOut:
    return await OrderService(db).update_order_status(order_id, payload.status)


# --- Stop-list (Barista / Admin) ---
@router.patch("/products/{product_id}/stop-list", response_model=ProductOut)
async def toggle_product_stop_list(
    product_id: int,
    payload: StopListUpdate,
    _: User = Depends(barista_or_admin),
    db: AsyncSession = Depends(get_db),
) -> ProductOut:
    return await MenuService(db).toggle_stop_list(product_id, payload.is_available)


# --- Products CRUD (Admin) ---
@router.get("/products", response_model=list[ProductOut])
async def list_products(
    _: User = Depends(barista_or_admin),
    db: AsyncSession = Depends(get_db),
) -> list[ProductOut]:
    return await MenuService(db).list_products()


@router.post("/products", response_model=ProductOut, status_code=status.HTTP_201_CREATED)
async def create_product(
    payload: ProductCreate,
    _: User = Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> ProductOut:
    return await MenuService(db).create_product(payload)


@router.put("/products/{product_id}", response_model=ProductOut)
async def update_product(
    product_id: int,
    payload: ProductUpdate,
    _: User = Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> ProductOut:
    return await MenuService(db).update_product(product_id, payload)


@router.delete("/products/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_product(
    product_id: int,
    _: User = Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> None:
    await MenuService(db).delete_product(product_id)


# --- Image Upload (Admin) ---
@router.post("/upload")
async def upload_image(
    file: UploadFile = File(...),
    _: User = Depends(admin_only),
) -> dict[str, str]:
    filename = file.filename or "image.jpg"
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Допустимы только изображения форматов JPG, PNG, WEBP",
        )
    content = await file.read()
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Размер файла не должен превышать 5 МБ",
        )

    uploads_dir = get_settings().uploads_dir
    uploads_dir.mkdir(parents=True, exist_ok=True)
    target_name = f"{uuid.uuid4().hex}{ext}"
    (uploads_dir / target_name).write_bytes(content)
    return {"url": f"/uploads/{target_name}"}


# --- Categories CRUD (Admin) ---
@router.get("/categories", response_model=list[CategoryOut])
async def list_categories(
    _: User = Depends(barista_or_admin),
    db: AsyncSession = Depends(get_db),
) -> list[CategoryOut]:
    return await MenuService(db).list_categories()


@router.post("/categories", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
async def create_category(
    payload: CategoryCreate,
    _: User = Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> CategoryOut:
    return await MenuService(db).create_category(payload)


@router.put("/categories/{category_id}", response_model=CategoryOut)
async def update_category(
    category_id: int,
    payload: CategoryUpdate,
    _: User = Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> CategoryOut:
    return await MenuService(db).update_category(category_id, payload)


# --- Promo codes (Admin) ---
@router.get("/promo-codes", response_model=list[PromoCodeOut])
async def list_promo_codes(
    _: User = Depends(barista_or_admin),
    db: AsyncSession = Depends(get_db),
) -> list[PromoCodeOut]:
    promos = await OrderRepository(db).get_all_promo_codes()
    return [PromoCodeOut.model_validate(p) for p in promos]


@router.post("/promo-codes", response_model=PromoCodeOut, status_code=status.HTTP_201_CREATED)
async def create_promo_code(
    payload: PromoCodeCreateRequest,
    _: User = Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> PromoCodeOut:
    repo = OrderRepository(db)
    if await repo.get_promo_by_code(payload.code):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Промокод с таким кодом уже существует",
        )
    promo = PromoCode(**payload.model_dump())
    db.add(promo)
    await db.commit()
    await db.refresh(promo)
    return PromoCodeOut.model_validate(promo)


@router.patch("/promo-codes/{promo_id}/toggle", response_model=PromoCodeOut)
async def toggle_promo_code(
    promo_id: int,
    _: User = Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> PromoCodeOut:
    promo = await db.get(PromoCode, promo_id)
    if promo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Промокод не найден")
    promo.is_active = not promo.is_active
    await db.commit()
    await db.refresh(promo)
    return PromoCodeOut.model_validate(promo)


# --- Bookings (Barista / Admin) ---
@router.get("/bookings", response_model=list[BookingOut])
async def list_all_bookings(
    _: User = Depends(barista_or_admin),
    db: AsyncSession = Depends(get_db),
) -> list[BookingOut]:
    return await BookingService(db).list_all_bookings()


@router.patch("/bookings/{booking_id}/status", response_model=BookingOut)
async def update_booking_status(
    booking_id: int,
    payload: BookingStatusUpdateRequest,
    _: User = Depends(barista_or_admin),
    db: AsyncSession = Depends(get_db),
) -> BookingOut:
    return await BookingService(db).update_status(booking_id, payload.status)


# --- Analytics Dashboard (Admin) ---
@router.get("/dashboard", response_model=DashboardOut)
async def get_dashboard(
    period: str = Query(default="week", pattern="^(day|week|month)$"),
    _: User = Depends(barista_or_admin),
    db: AsyncSession = Depends(get_db),
) -> DashboardOut:
    return await OrderService(db).get_dashboard(period=period)


# --- No-Code Site Settings (Admin) ---
@router.put("/settings", response_model=dict[str, str])
async def update_site_settings(
    payload: SiteSettingsUpdateRequest,
    _: User = Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    return await SettingsService(db).update_settings(payload.settings)
