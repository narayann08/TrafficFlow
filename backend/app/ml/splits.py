"""
splits.py: decides which days a model learns from and which days it is tested on.

Who calls this:  ml/train.py, ml/champion.py
Why it exists:   testing on days the model has already seen is cheating. Half hours next
                 to each other are nearly the same, so rows are never shuffled: we
                 always learn from older days and test on newer ones.

With 9 days of data, day 1 to day 9 (this is called "walk-forward" testing):

    window 1:  learn from days 1-4,  test on day 5
    window 2:  learn from days 1-5,  test on day 6
    ...
    window 5:  learn from days 1-8,  test on day 9
"""

from datetime import date

import numpy as np
import pandas as pd
from sklearn.model_selection import TimeSeriesSplit

from app.ml.dataset import full_days

MAX_WINDOWS = 5  # test windows at most
MIN_TRAIN_DAYS = 4  # even the first window learns from at least this many days
DATA_DAYS_PER_TEST_DAY = 15  # windows are 1 day long, 2 days from 30 days of data


def days_to_use(data: pd.DataFrame) -> list[date]:
    """The full days, oldest first. A day with an outage would be an unfair test day.

    With too few full days, every day is used.
    """
    complete = full_days(data)
    if len(complete) > MIN_TRAIN_DAYS:
        return complete
    return sorted(data["local_date"].unique())


def make_windows(data: pd.DataFrame, test_from: date | None = None) -> list[list[date]]:
    """The test windows, oldest first. Each window is a list of days (Indian dates).

    Normally: the newest days, in up to 5 windows. With test_from (the weekly
    retraining): exactly the days from test_from on, cut into up to 5 windows.
    """
    all_days = days_to_use(data)
    if test_from is not None:
        return windows_since(all_days, test_from)

    window_length = max(1, len(all_days) // DATA_DAYS_PER_TEST_DAY)
    count = min(MAX_WINDOWS, (len(all_days) - MIN_TRAIN_DAYS) // window_length)
    if count < 1:
        raise ValueError(
            f"Need at least {MIN_TRAIN_DAYS + 1} days to compare models "
            f"({len(all_days)} so far)."
        )
    test_days = all_days[-count * window_length :]
    return [
        test_days[start : start + window_length]
        for start in range(0, len(test_days), window_length)
    ]


def windows_since(all_days: list[date], test_from: date) -> list[list[date]]:
    """All days from test_from on, cut into up to 5 windows of about the same length."""
    test_days = [day for day in all_days if day >= test_from]
    if not test_days or test_days[0] == all_days[0]:
        raise ValueError("Need days before and after test_from to compare models.")
    count = min(MAX_WINDOWS, len(test_days))
    return [list(chunk) for chunk in np.array_split(np.array(test_days), count)]


def window_masks(data: pd.DataFrame, window: list[date]) -> tuple[pd.Series, pd.Series]:
    """(rows to learn from = every day before the window, rows to test on = the window)."""
    is_train = data["local_date"] < window[0]
    is_test = data["local_date"].isin(window)
    return is_train, is_test


def make_date_splits(
    local_dates: pd.Series, n_splits: int = 3
) -> list[tuple[np.ndarray, np.ndarray]]:
    """The same idea for choosing settings: (rows to learn from, rows to check on), 3 times.

    TimeSeriesSplit is given the DAYS, not the rows. Split by rows, it would cut
    through the middle of a day and put 9:00 in one part and 9:30 in the other.
    """
    all_days = np.array(sorted(local_dates.unique()))
    if len(all_days) < 3:
        raise ValueError("Need at least 3 days to choose settings.")
    n_splits = min(n_splits, len(all_days) - 1)
    splits = []
    for learn, check in TimeSeriesSplit(n_splits).split(all_days):
        learn_rows = np.flatnonzero(local_dates.isin(all_days[learn]))
        check_rows = np.flatnonzero(local_dates.isin(all_days[check]))
        splits.append((learn_rows, check_rows))
    return splits
