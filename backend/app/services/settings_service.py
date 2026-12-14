from sqlalchemy.ext.asyncio import AsyncSession

from app.core.redis import SETTINGS_CACHE_KEY, SETTINGS_CACHE_TTL, redis_manager
from app.repositories.settings_repo import SettingsRepository


class SettingsService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.repo = SettingsRepository(db)

    async def get_settings(self) -> dict[str, str]:
        cached = await redis_manager.get_json(SETTINGS_CACHE_KEY)
        if isinstance(cached, dict):
            return {str(k): str(v) for k, v in cached.items()}

        data = await self.repo.get_all()
        await redis_manager.set_json(SETTINGS_CACHE_KEY, data, ttl=SETTINGS_CACHE_TTL)
        return data

    async def update_settings(self, values: dict[str, str]) -> dict[str, str]:
        updated = await self.repo.upsert_many(values)
        await self.db.commit()
        await redis_manager.delete(SETTINGS_CACHE_KEY)
        await redis_manager.set_json(SETTINGS_CACHE_KEY, updated, ttl=SETTINGS_CACHE_TTL)
        return updated
