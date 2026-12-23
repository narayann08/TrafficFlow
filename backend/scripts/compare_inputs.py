"""
compare_inputs.py: do the weather inputs help the models? Read-only, saves nothing.

Who calls this:  you, by hand (run from backend/):
                   python -m scripts.compare_inputs
                   python -m scripts.compare_inputs --last-day 2026-12-22 --quick
Why it exists:   an input can look important and still not help on new days, for
                 example temperature, which mostly repeats the time of day. This
                 runs the same walk-forward comparison as train_models for each set
                 of inputs, so the choice in features.py rests on numbers. Run it
                 again once there are rainy days in the data.
"""

import argparse
import logging
import sys
from datetime import date, timedelta

import numpy as np
import pandas as pd

from app.config import settings
from app.ml.dataset import days_with_data, load_training_data
from app.ml.features import NUMERIC_FEATURES, build_features
from app.ml.models import ML_MODELS, MODEL_LABELS
from app.ml.train import train_and_compare
from app.timeutil import today_local

TIME_AND_DAY = [
    "hour",
    "minute_of_day",
    "time_sin",
    "time_cos",
    "day_of_week",
    "is_weekend",
    "is_holiday",
]
INPUT_SETS = {
    "in use now": NUMERIC_FEATURES,
    "time and day + rain + temperature": [
        *TIME_AND_DAY,
        "rain_mm",
        "is_raining",
        "temperature_c",
    ],
    "time and day + rain": [*TIME_AND_DAY, "rain_mm", "is_raining"],
    "time and day only (no weather)": TIME_AND_DAY,
}


def weather_check(data: pd.DataFrame) -> None:
    """How much of the temperature the half hour alone explains, and how much rain fell."""
    features = build_features(data)
    temperature = features["temperature_c"]
    by_slot = temperature.groupby(features["minute_of_day"]).transform("mean")
    explained = (
        1
        - ((temperature - by_slot) ** 2).sum()
        / ((temperature - temperature.mean()) ** 2).sum()
    )
    rainy = int((features["is_raining"] == 1).sum())
    print(
        f"Temperature: {explained:.0%} of its ups and downs are just the time of day "
        f"(the same half hour on other days). Rainy slots: {rainy} of {len(features):,}."
    )
    print(
        "Correlation of temperature with the ratio: "
        f"{np.corrcoef(temperature, data['congestion_ratio'])[0, 1]:+.2f}\n"
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Compare model inputs (read-only).")
    parser.add_argument(
        "--last-day",
        type=date.fromisoformat,
        help="newest IST day to use, YYYY-MM-DD (default: yesterday)",
    )
    parser.add_argument("--quick", action="store_true", help="tiny grids (tests)")
    args = parser.parse_args()
    logging.basicConfig(level="WARNING")

    last_day = args.last_day or today_local() - timedelta(days=1)
    data = load_training_data(last_day=min(last_day, today_local() - timedelta(days=1)))
    print(
        f"Data: {min(data['local_date'])} -> {max(data['local_date'])} "
        f"({days_with_data(data)} full days, {data['hotspot_id'].nunique()} junctions, "
        f"{settings.mongodb_db})"
    )
    weather_check(data)

    seen: set[frozenset[str]] = set()
    print(
        f"{'inputs':<36}{'model':<20}{'MAE ratio (+/- spread)':>24}"
        f"{'vs baseline':>13}{'windows won':>13}"
    )
    baseline_printed = False
    for label, numeric in INPUT_SETS.items():
        if frozenset(numeric) in seen:
            continue
        seen.add(frozenset(numeric))
        results = train_and_compare(data, quick=args.quick, numeric=numeric)["results"]
        windows = len(results["baseline"]["per_window"])
        names = ML_MODELS if baseline_printed else ["baseline", *ML_MODELS]
        baseline_printed = True
        for name in names:
            metrics = results[name]
            error = f"{metrics['mae_ratio']:.3f} +/- {metrics['mae_ratio_std']:.3f}"
            vs = "-" if name == "baseline" else f"{metrics['vs_baseline_pct']:+.1f}%"
            won = (
                "-"
                if name == "baseline"
                else f"{metrics['windows_beaten']} of {windows}"
            )
            shown = "(all sets)" if name == "baseline" else label
            print(f"{shown:<36}{MODEL_LABELS[name]:<20}{error:>24}{vs:>13}{won:>13}")
        print()
    return 0


if __name__ == "__main__":
    sys.exit(main())
