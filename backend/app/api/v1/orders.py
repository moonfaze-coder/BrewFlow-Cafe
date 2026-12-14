from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.models import User
from app.schemas.order import (
    OrderCalculateRequest,
    OrderCalculateResponse,
    OrderCreateRequest,
    OrderOut,
    PaginatedOrdersOut,
)
from app.services.order_service import OrderService

router = APIRouter(prefix="/orders", tags=["Orders"])


@router.post("/calculate", response_model=OrderCalculateResponse)
async def calculate_order(
    payload: OrderCalculateRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OrderCalculateResponse:
    return await OrderService(db).calculate(user, payload)


@router.post("", response_model=OrderOut, status_code=status.HTTP_201_CREATED)
async def create_order(
    payload: OrderCreateRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OrderOut:
    return await OrderService(db).create_order(user, payload)


@router.get("/my", response_model=PaginatedOrdersOut)
async def get_my_orders(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PaginatedOrdersOut:
    return await OrderService(db).get_my_orders(user, page=page, page_size=page_size)
