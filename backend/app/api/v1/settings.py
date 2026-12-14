from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.services.settings_service import SettingsService

router = APIRouter(tags=["Settings"])


@router.get("/settings", response_model=dict[str, str])
async def get_site_settings(db: AsyncSession = Depends(get_db)) -> dict[str, str]:
    return await SettingsService(db).get_settings()
