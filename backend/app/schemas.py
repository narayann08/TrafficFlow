"""
schemas.py: Pydantic models that describe every JSON answer of the API.

Who calls this:  the routers (as response_model=...).
Why it exists:   Swagger (/docs) shows the exact shapes, and FastAPI checks that
                 our own output matches them. Field names follow docs/reference/api.md.
"""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel

Level = Literal["low", "normal", "high", "heavy"]


class Hotspot(BaseModel):
    id: str
    name: str
    area: str
    road: str
    lat: float
    lon: float


class HotspotList(BaseModel):
    hotspots: list[Hotspot]


class LatestReading(BaseModel):
    slot_time: datetime
    local_time: str  # "HH:MM" in IST
    current_speed_kmph: float
    free_flow_speed_kmph: float
    congestion_ratio: float
    level: Level
    delay_min: float
    confidence: float
    road_closure: bool
    is_stale: bool


class HotspotDetail(BaseModel):
    hotspot: Hotspot
    latest: LatestReading | None  # None until the first reading is collected


class LiveHotspot(LatestReading):
    id: str
    name: str
    area: str
    lat: float
    lon: float


class CitySummary(BaseModel):
    name: str
    average_ratio: float | None  # None when no hotspot has fresh data
    level: Level | None
    hotspots_reporting: int


class LiveWeather(BaseModel):
    temperature_c: float
    rain_mm: float
    weather_code: int


class LiveResponse(BaseModel):
    updated_at: datetime | None  # newest slot_time; None when there is no data yet
    city: CitySummary
    weather: LiveWeather | None
    hotspots: list[LiveHotspot]  # worst first


class HistoryPoint(BaseModel):
    slot_time: datetime
    local_time: str
    congestion_ratio: float
    level: Level
    current_speed_kmph: float
    free_flow_speed_kmph: float


class HistoryResponse(BaseModel):
    hotspot_id: str
    hours: int
    points: list[HistoryPoint]  # oldest first


class PatternCell(BaseModel):
    day_of_week: int  # 0 = Monday ... 6 = Sunday (IST)
    hour: int  # 0-23 (IST)
    average_ratio: float
    level: Level
    samples: int


class PatternResponse(BaseModel):
    hotspot_id: str
    weeks: int
    days_covered: int
    cells: list[PatternCell]


class DataStatus(BaseModel):
    last_slot_time: datetime | None
    minutes_since_last_reading: int | None
    is_fresh: bool
    days_collected: int
    min_training_days: int
    active_hotspots: int


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded", "down"]
    time: datetime
    db: Literal["connected", "unreachable"]
    data: DataStatus | None = None  # left out when the database is down
