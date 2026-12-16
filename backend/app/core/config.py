from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Waylo Travel OS API"
    app_version: str = "0.1.0"
    cors_origins: list[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    provider_mode: str = "mock"  # Phase 2: "live" (Duffel, Expedia/Amadeus, Uber, Google Places)

    model_config = SettingsConfigDict(env_file=".env", env_prefix="WAYLO_", extra="ignore")


settings = Settings()
