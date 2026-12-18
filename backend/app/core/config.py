from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "lesGo Travel OS API"
    app_version: str = "0.1.0"
    cors_origins: list[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    provider_mode: str = "mock"  # "mock" or "live" (Amadeus / Duffel sandbox with mock fallback)
    amadeus_client_id: str = ""
    amadeus_client_secret: str = ""
    amadeus_base_url: str = "https://test.api.amadeus.com"
    duffel_token: str = ""
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    cache_ttl_seconds: int = 600

    model_config = SettingsConfigDict(env_file=".env", env_prefix="LESGO_", extra="ignore")


settings = Settings()
