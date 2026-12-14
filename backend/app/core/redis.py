import json
import logging
from typing import Any

from redis.asyncio import Redis

from app.core.config import get_settings

logger = logging.getLogger(__name__)

MENU_CACHE_KEY = "menu:all"
MENU_CACHE_TTL = 600
SETTINGS_CACHE_KEY = "site:settings"
SETTINGS_CACHE_TTL = 600
BARISTA_ORDERS_CHANNEL = "orders:barista"


def order_channel(order_id: str) -> str:
    return f"order:{order_id}"


class RedisManager:
    def __init__(self) -> None:
        self._client: Redis | None = None

    async def connect(self) -> None:
        settings = get_settings()
        self._client = Redis.from_url(
            settings.redis_url,
            encoding="utf-8",
            decode_responses=True,
        )

    async def disconnect(self) -> None:
        if self._client is not None:
            await self._client.aclose()
            self._client = None

    @property
    def client(self) -> Redis | None:
        return self._client

    async def ping(self) -> bool:
        if self._client is None:
            return False
        try:
            return bool(await self._client.ping())
        except Exception:
            return False

    async def get_json(self, key: str) -> Any | None:
        if self._client is None:
            return None
        try:
            raw = await self._client.get(key)
            if raw is None:
                return None
            return json.loads(raw)
        except Exception as exc:
            logger.warning("Redis get failed for key %s: %s", key, exc)
            return None

    async def set_json(self, key: str, value: Any, ttl: int = 600) -> None:
        if self._client is None:
            return
        try:
            await self._client.set(key, json.dumps(value, default=str), ex=ttl)
        except Exception as exc:
            logger.warning("Redis set failed for key %s: %s", key, exc)

    async def delete(self, *keys: str) -> None:
        if self._client is None or not keys:
            return
        try:
            await self._client.delete(*keys)
        except Exception as exc:
            logger.warning("Redis delete failed for keys %s: %s", keys, exc)

    async def publish(self, channel: str, payload: dict[str, Any]) -> None:
        if self._client is None:
            return
        try:
            await self._client.publish(channel, json.dumps(payload, default=str))
        except Exception as exc:
            logger.warning("Redis publish failed on %s: %s", channel, exc)


redis_manager = RedisManager()
