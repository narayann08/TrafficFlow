"""
schemas.py: Pydantic models that describe every JSON answer of the API.

Who calls this:  the routers (as response_model=...).
Why it exists:   Swagger (/docs) shows the exact shapes, and FastAPI checks that
                 our own output matches them. Field names follow docs/reference/api.md.
"""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Level = Literal["low", "normal", "high", "heavy"]


class Hotspot(BaseModel):
    id: str
    name: str
    name_gu: str  # the same name in Gujarati letters
    area: str
    lat: float
    lon: float


class HotspotList(BaseModel):
    hotspots: list[Hotspot]


class LatestReading(BaseModel):
    slot_time: datetime  # start of the half hour the reading belongs to
    local_time: str  # slot_time as "HH:MM" in IST
    fetched_at: datetime  # when it was really taken, some minutes into the slot
    congestion_ratio: float  # travel time when empty / now, 1.0 = empty road
    slowest_ratio: float  # only the slowest quarter of the roads here
    level: Level
    road_closure: bool  # part of a road here is closed
    is_stale: bool


class HotspotDetail(BaseModel):
    hotspot: Hotspot
    latest: LatestReading | None  # None until the first reading is collected


class LiveHotspot(LatestReading):
    id: str
    name: str
    name_gu: str  # the same name in Gujarati letters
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
    fetched_at: datetime | None  # when the newest reading was really taken
    city: CitySummary
    weather: LiveWeather | None
    hotspots: list[LiveHotspot]  # worst first


class CitySlot(BaseModel):
    slot_time: datetime
    local_time: str  # "HH:MM" in IST
    average_ratio: float  # over the junctions read in this slot
    level: Level
    junctions: int


class UsualCitySlot(BaseModel):
    local_time: str  # "HH:MM" in IST, start of the half hour
    average_ratio: float
    level: Level
    days: int  # earlier same weekdays with this half hour


class CityDayResponse(BaseModel):
    date: str  # today in IST, YYYY-MM-DD
    day_of_week: int  # 0 = Monday ... 6 = Sunday
    special_day: str | None  # name of today's holiday or local event, if any
    usual_days: int  # earlier same weekdays the usual is built from (0 = no usual yet)
    today: list[CitySlot]  # oldest first
    usual: list[UsualCitySlot]  # by time of day


class HistoryPoint(BaseModel):
    slot_time: datetime
    local_time: str
    fetched_at: datetime  # when it was really taken
    congestion_ratio: float
    level: Level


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
    last_fetched_at: datetime | None  # when the newest reading was really taken
    minutes_since_last_reading: int | None
    is_fresh: bool
    days_collected: int
    min_training_days: int
    active_hotspots: int


class ModelStatus(BaseModel):
    model_config = ConfigDict(protected_namespaces=())  # fields may start with model_

    method: Literal["model", "baseline", "none"]
    model_version: str | None  # None while the fallback baseline is used
    model_name: str | None  # e.g. "Gradient Boosting"
    trained_at: datetime | None
    days_of_data: int


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded", "down"]
    time: datetime
    db: Literal["connected", "unreachable"]
    data: DataStatus | None = None  # left out when the database is down
    model: ModelStatus | None = None  # left out when the database is down


class ForecastSlot(BaseModel):
    slot_time: datetime
    local_time: str
    predicted_ratio: float
    level: Level
    actual_ratio: float | None  # the reading, once that slot has been collected


class ForecastResponse(ModelStatus):
    hotspot_id: str
    date: str  # IST date, YYYY-MM-DD
    generated_at: datetime
    slots: list[ForecastSlot]
    busiest: str | None  # the busiest 2-hour window, "6–8 pm"; None = free flow all day
    hints: list[str]


class BestTimeOption(BaseModel):
    local_time: str
    average_ratio: float  # the route's empty-road time / its time when leaving now
    level: Level
    arrival_minutes: list[int]  # until each junction; the last one is the trip


class BestTimeResponse(ModelStatus):
    date: str
    hotspots: list[str]  # in route order
    distance_km: float  # by road, from the first junction to the last
    empty_minutes: list[float]  # until each junction on empty roads
    options: list[BestTimeOption]  # best (freest) first
    best: BestTimeOption
    worst: BestTimeOption


class WindowScore(BaseModel):
    """One test window: the model learned only from the days before `from`."""

    from_: str = Field(alias="from", serialization_alias="from")
    to: str
    mae_ratio: float
    level_accuracy: float
    macro_f1: float


class ModelScore(BaseModel):
    """Averages over the test windows (cards from before windows have one test block)."""

    name: str
    label: str
    mae_ratio: float
    mae_ratio_std: float = 0.0  # spread of the error between windows
    level_accuracy: float
    macro_f1: float
    vs_baseline_pct: float
    windows_beaten: int | None = None  # windows with a lower error than the baseline
    per_window: list[WindowScore] = []


class FeatureImportance(BaseModel):
    feature: str
    importance: float


class TrainingData(BaseModel):
    model_config = ConfigDict(extra="ignore")

    from_: str = Field(alias="from", serialization_alias="from")
    to: str
    days: int
    train_days: int  # days before the first test window
    test_days: int
    test_windows: int = 1
    days_by_type: dict[str, int] | None = None
    rows: int
    hotspots: int


class Champion(BaseModel):
    version: str
    name: str
    label: str
    created_at: datetime
    training_data: TrainingData
    notes: str


class ModelResponse(BaseModel):
    status: Literal["ready", "collecting_data"]
    method: Literal["model", "baseline", "none"]
    days_collected: int
    min_training_days: int
    champion: Champion | None
    comparison: list[ModelScore]
    feature_importance: list[FeatureImportance]
    confusion_matrix: list[list[int]]  # rows = real level, columns = predicted
    level_thresholds: dict[str, float]


class AccuracyDay(BaseModel):
    date: str
    model_version: str | None
    method: Literal["model", "baseline"]
    n_slots: int
    mae_ratio: float
    level_accuracy: float
    macro_f1: float | None = None
    baseline_mae_ratio: float
    baseline_level_accuracy: float
    baseline_macro_f1: float | None = None
    rush_n_slots: int = 0  # 8-11 am and 5-9 pm IST (0 on days scored before this existed)
    rush_level_accuracy: float | None = None
    rush_baseline_level_accuracy: float | None = None


class AccuracySummary(BaseModel):
    days_scored: int
    slots_checked: int = 0
    avg_level_accuracy: float | None = None
    avg_baseline_level_accuracy: float | None = None
    avg_rush_level_accuracy: float | None = None
    avg_rush_baseline_level_accuracy: float | None = None
    avg_mae_ratio: float | None = None
    avg_baseline_mae_ratio: float | None = None
    avg_macro_f1: float | None = None
    avg_baseline_macro_f1: float | None = None


class AccuracyResponse(BaseModel):
    days: list[AccuracyDay]  # oldest first
    summary: AccuracySummary
    # before any day is scored: the IST date the first check is due, if forecasts are saved
    first_check_on: str | None = None
