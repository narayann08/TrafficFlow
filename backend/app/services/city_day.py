"""
city_day.py: today's city-wide curve next to the usual one for this weekday.

Who calls this:  routers/traffic.py (GET /api/traffic/city/day), for the home page.
Why it exists:   "is it busier than usual?" needs a fair usual: the same weekday in the
                 last 4 weeks, without holidays.
"""

from datetime import UTC, datetime, timedelta

import pandas as pd

from app.db import get_db
from app.hotspots import load_hotspots
from app.levels import ratio_to_level
from app.services.days import special_day_name
from app.services.traffic_data import READINGS, keep_until_new_data
from app.timeutil import to_local_hhmm, to_local_times, today_local

USUAL_WEEKS = 4  # the usual comes from up to this many earlier same weekdays


@keep_until_new_data
def get_city_day() -> dict:
    """The city average per half hour: today so far, and the usual for this weekday."""
    today = today_local()
    averages = city_slot_averages(
        datetime.now(UTC) - timedelta(weeks=USUAL_WEEKS, days=1)
    )
    is_today = averages["date"] == today
    is_usual = (
        (averages["date"] < today)
        & (averages["weekday"] == today.weekday())
        & averages["date"].map(lambda day: special_day_name(day) is None).astype(bool)
    )
    earlier = averages[is_usual]
    return {
        "date": today.isoformat(),
        "day_of_week": today.weekday(),
        "special_day": special_day_name(today),
        "usual_days": int(earlier["date"].nunique()),
        "today": [
            {
                "slot_time": row.slot_time,
                "local_time": row.local_time,
                "average_ratio": round(float(row.average_ratio), 3),
                "level": ratio_to_level(row.average_ratio),
                "junctions": int(row.junctions),
            }
            for row in averages[is_today].itertuples()
        ],
        "usual": usual_curve(earlier),
    }


def usual_curve(earlier: pd.DataFrame) -> list[dict]:
    """The average of the earlier days for each half hour."""
    by_time = earlier.groupby("local_time")["average_ratio"]
    curve = by_time.agg(average="mean", days="count")
    return [
        {
            "local_time": row.Index,
            "average_ratio": round(float(row.average), 3),
            "level": ratio_to_level(row.average),
            "days": int(row.days),
        }
        for row in curve.itertuples()
    ]


def city_slot_averages(since: datetime) -> pd.DataFrame:
    """One row per half hour since `since`: the average ratio of all junctions, in time order.

    MongoDB does the averaging, so ~1,300 rows travel here instead of ~50,000 readings.
    Half hours with readings from under half the junctions are left out: their average
    would depend on which junctions happened to answer.
    """
    rows = get_db()[READINGS].aggregate(
        [
            {"$match": {"slot_time": {"$gte": since}}},
            {
                "$group": {
                    "_id": "$slot_time",
                    "average_ratio": {"$avg": "$congestion_ratio"},
                    "junctions": {"$sum": 1},
                }
            },
        ]
    )
    data = pd.DataFrame(list(rows), columns=["_id", "average_ratio", "junctions"])
    data = data.rename(columns={"_id": "slot_time"})
    data = data[data["junctions"] * 2 >= len(load_hotspots())]
    data = data.sort_values("slot_time")
    local = to_local_times(data["slot_time"])
    return data.assign(
        local_time=[to_local_hhmm(moment) for moment in data["slot_time"]],
        date=local.dt.date,
        weekday=local.dt.day_of_week,
    )
