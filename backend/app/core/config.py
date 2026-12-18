import base64
import hashlib
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


PROJECT_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    app_name: str = "HealOps"
    app_env: str = "development"
    app_port: int = 8000
    database_url: str
    frontend_url: str = "http://localhost:5173"
    cors_origins: str = ""

    # Security & Auth
    jwt_secret_key: str = "dev-insecure-jwt-secret-change-in-production"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 12  # 12 hours
    encryption_key: str = ""
    rate_limit_requests: int = 120
    rate_limit_window_seconds: int = 60
    auth_rate_limit_requests: int = 20

    # Bootstrap initial admin (optional, only used when no users exist)
    bootstrap_admin_username: str = "admin"
    bootstrap_admin_email: str = "admin@healops.local"
    bootstrap_admin_password: str = ""

    # SSH & Monitoring
    ssh_connect_timeout_seconds: int = 10
    ssh_command_timeout_seconds: int = 15
    ssh_max_concurrency: int = 5
    ssh_max_retries: int = 2
    monitoring_enabled: bool = True
    monitoring_poll_interval_seconds: int = 30

    # AI Integration (backend-only)
    ai_provider: str = "openai"  # openai | gemini | custom
    ai_api_key: str = ""
    ai_model: str = "gpt-4o-mini"
    ai_base_url: str = ""
    ai_timeout_seconds: int = 30
    ai_max_log_chars: int = 6000

    # Notifications
    alert_webhook_url: str = ""

    model_config = SettingsConfigDict(
        env_file=PROJECT_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    def get_cors_origins(self) -> list[str]:
        origins = [self.frontend_url.rstrip("/")]
        if self.cors_origins:
            for item in self.cors_origins.split(","):
                cleaned = item.strip().rstrip("/")
                if cleaned and cleaned not in origins:
                    origins.append(cleaned)
        return origins

    def get_fernet_key(self) -> bytes:
        if self.encryption_key:
            raw = self.encryption_key.encode("utf-8")
            # Accept valid 44-byte urlsafe base64 Fernet key directly, or derive deterministically
            if len(raw) == 44:
                return raw
            digest = hashlib.sha256(raw).digest()
            return base64.urlsafe_b64encode(digest)
        digest = hashlib.sha256(self.jwt_secret_key.encode("utf-8")).digest()
        return base64.urlsafe_b64encode(digest)


settings = Settings()
