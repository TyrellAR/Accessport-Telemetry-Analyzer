from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url

PROJECT_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    """Centralized application configuration."""

    model_config = SettingsConfigDict(
        env_file=PROJECT_ROOT / ".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
        hide_input_in_errors=True,
    )

    app_name: str = "Accessport Telemetry Analyzer"
    app_version: str = "0.1.0"

    app_env: Literal[
        "development",
        "testing",
        "production",
    ] = "development"

    debug: bool = False

    public_demo_mode: bool = False
    admin_api_token: SecretStr | None = None

    database_url: SecretStr = SecretStr("sqlite:///./accessport_telemetry.db")

    database_echo: bool = False

    database_pool_size: int = Field(default=5, ge=1, le=50)
    database_max_overflow: int = Field(default=10, ge=0, le=50)

    @model_validator(mode="after")
    def validate_configuration(self) -> "Settings":
        try:
            url = make_url(self.database_url.get_secret_value())
        except Exception:
            raise ValueError("Invalid DATABASE_URL") from None

        if url.drivername not in {
            "sqlite",
            "sqlite+pysqlite",
            "postgresql+psycopg",
        }:
            raise ValueError("Unsupported database driver")

        if self.app_env == "production":
            if url.get_backend_name() != "postgresql":
                raise ValueError("Production requires PostgreSQL")

            if self.debug or self.database_echo:
                raise ValueError(
                    "Debug and database echo must be disabled in production"
                )

            if not self.public_demo_mode:
                raise ValueError("Production requires public demo mode")

            if (
                self.admin_api_token is None
                or len(self.admin_api_token.get_secret_value()) < 32
            ):
                raise ValueError("Production requires a strong admin API token")

        return self


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()
