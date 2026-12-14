from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "BrewFlow Cafe API"
    debug: bool = False

    database_url: str = Field(
        default="postgresql+asyncpg://brewflow:brewflow@localhost:5432/brewflow_db",
        alias="DATABASE_URL",
    )
    redis_url: str = Field(
        default="redis://localhost:6379/0",
        alias="REDIS_URL",
    )

    jwt_secret_key: str = Field(
        default="",
        alias="JWT_SECRET_KEY",
    )
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = Field(
        default=30,
        alias="JWT_ACCESS_TOKEN_EXPIRE_MINUTES",
    )
    jwt_refresh_token_expire_days: int = Field(
        default=7,
        alias="JWT_REFRESH_TOKEN_EXPIRE_DAYS",
    )

    cors_origins: list[str] = Field(
        default=["http://localhost:5173", "http://localhost:3000", "http://localhost"],
        alias="CORS_ORIGINS",
    )

    cafe_open_hour: int = Field(default=8, alias="CAFE_OPEN_HOUR")
    cafe_close_hour: int = Field(default=22, alias="CAFE_CLOSE_HOUR")
    cafe_max_seats_per_slot: int = Field(default=40, alias="CAFE_MAX_SEATS_PER_SLOT")

    uploads_dir: Path = Path("uploads")

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, v: object) -> list[str]:
        if isinstance(v, str):
            v = v.strip()
            if v.startswith("["):
                import json

                return list(json.loads(v))
            return [origin.strip() for origin in v.split(",") if origin.strip()]
        if isinstance(v, list):
            return [str(item) for item in v]
        return ["http://localhost:5173"]


@lru_cache
def get_settings() -> Settings:
    return Settings()
