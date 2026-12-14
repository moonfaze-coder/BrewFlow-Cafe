from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.menu import CategoryWithProductsOut
from app.services.menu_service import MenuService

router = APIRouter(tags=["Menu"])


@router.get("/menu", response_model=list[CategoryWithProductsOut])
async def get_menu(db: AsyncSession = Depends(get_db)) -> list[CategoryWithProductsOut]:
    return await MenuService(db).get_public_menu()
