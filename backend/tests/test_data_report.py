"""
test_data_report.py: checks the fill-rate maths of the data quality report.

Why it exists: the ">= 95% of slots filled" check in Phase 2's Definition of Done
relies on this table; a wrong count would hide gaps in the training data.
"""

import pandas as pd

from scripts.data_report import hotspot_table


def test_hotspot_table_counts_fill_rate_and_levels() -> None:
    readings = pd.DataFrame(
        [
            {"hotspot_id": "a", "confidence": 0.9, "level": "low"},
            {"hotspot_id": "a", "confidence": 0.3, "level": "high"},
            {"hotspot_id": "a", "confidence": 0.8, "level": "low"},
            {"hotspot_id": "a", "confidence": 0.7, "level": "heavy"},
        ]
    )
    table = hotspot_table(readings, ["a", "b"], expected=8).set_index("hotspot")
    assert table.loc["a", "filled"] == 4
    assert table.loc["a", "pct"] == 50.0
    assert table.loc["a", "low_conf"] == 25.0
    assert table.loc["a", "low"] == 50.0
    assert table.loc["b", "filled"] == 0  # a hotspot with no data still shows up


def test_hotspot_table_with_no_readings_at_all() -> None:
    table = hotspot_table(pd.DataFrame(), ["a"], expected=48)
    assert table.loc[0, "pct"] == 0.0
