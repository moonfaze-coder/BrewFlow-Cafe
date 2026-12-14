from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import SiteSetting


class SettingsRepository:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def get_all(self) -> dict[str, str]:
        result = await self.db.execute(select(SiteSetting))
        return {row.key: row.value for row in result.scalars().all()}

    async def upsert_many(self, values: dict[str, str]) -> dict[str, str]:
        for key, value in values.items():
            existing = await self.db.get(SiteSetting, key)
            if existing is None:
                self.db.add(SiteSetting(key=key, value=value))
            else:
                existing.value = value
        await self.db.flush()
        return await self.get_all()
