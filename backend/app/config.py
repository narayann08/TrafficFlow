"""
config.py: reads all settings from environment variables (or the .env file).

Why: keeps secrets out of the code and puts every setting in one place.
"""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    mongodb_uri: str
    mongodb_db: str = "trafficflow_dev"
    tomtom_api_key: str = ""
    city_name: str = "Ahmedabad"
    city_lat: float = 23.0225
    city_lon: float = 72.5714
    timezone: str = "Asia/Kolkata"
    collect_interval_min: int = 30
    min_training_days: int = 14
    admin_token: str = ""
    cors_origins: str = "http://localhost:3000"
    log_level: str = "INFO"


settings = Settings()
