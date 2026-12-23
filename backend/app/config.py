"""
config.py: reads all settings from environment variables (or the .env file).

Why: keeps secrets out of the code and puts every setting in one place.
"""

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    mongodb_uri: str = ""
    mongodb_db: str = "trafficflow_dev"
    tomtom_api_key: str = ""
    city_name: str = "Ahmedabad"
    city_lat: float = 23.0225
    city_lon: float = 72.5714
    timezone: str = "Asia/Kolkata"
    collect_interval_min: int = 30
    # The first way of measuring (one TomTom request per junction, 10 junctions). The
    # website and forecasts use the map tiles instead (D-16); set to true only to
    # compare the two again with scripts/compare_methods.py.
    collect_point_readings: bool = False
    min_training_days: int = 14
    admin_token: str = ""
    cors_origins: str = "http://localhost:3000"
    # per visitor (app/protection.py); a page load is about 10 requests. 0 = no limit
    requests_per_minute: int = Field(default=600, ge=0)
    # how many proxies stand in front of the API: 0 on your own PC. On a host, count them
    # once on the real server (app/protection.py logs what it sees) before setting this:
    # a number too low makes all visitors share one limit.
    trusted_proxies: int = Field(default=0, ge=0)
    log_level: str = "INFO"

    @field_validator("collect_interval_min")
    @classmethod
    def interval_divides_hour(cls, value: int) -> int:
        if value <= 0 or 60 % value != 0:
            raise ValueError("collect_interval_min must be a positive divisor of 60")
        return value


settings = Settings()
