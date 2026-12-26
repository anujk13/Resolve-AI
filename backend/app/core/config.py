import os
from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "ResolveAI"
    app_env: str = "development"
    debug: bool = True

    jwt_secret_key: str = "dev-only-secret-change-in-production-resolveai-2026-key"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 720

    database_url: str = f"sqlite:///{(BASE_DIR / 'resolveai.db').as_posix()}"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.0-flash"

    chroma_persist_dir: str = str(BASE_DIR / "chroma_data")
    embedding_model: str = "all-MiniLM-L6-v2"
    embedding_local_only: bool = True
    rag_top_k: int = 4
    rag_relevance_threshold: float = 0.30
    upload_dir: str = str(BASE_DIR / "uploads")

    seed_demo_data: bool = True
    default_admin_email: str = "admin@resolveai.demo"
    default_admin_password: str = "Admin@12345"
    default_customer_email: str = "customer@resolveai.demo"
    default_customer_password: str = "Customer@12345"

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def has_gemini_key(self) -> bool:
        return bool(self.gemini_api_key and self.gemini_api_key.strip())


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    os.makedirs(settings.chroma_persist_dir, exist_ok=True)
    os.makedirs(settings.upload_dir, exist_ok=True)
    return settings
