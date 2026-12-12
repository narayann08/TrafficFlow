"""
levels.py: turns raw speeds into a congestion ratio and one of four levels
(low, normal, high, heavy).

Who calls this:  services/collector.py (every reading), later the API and ML code.
Why it exists:   one single definition of "how bad is the traffic", so the
                 collector, the API and the models can never disagree.
                 Thresholds come from docs/reference/ml-design.md §2.
"""

LEVEL_THRESHOLDS = [  # (minimum ratio, level): checked from top to bottom
    (0.80, "low"),
    (0.60, "normal"),
    (0.40, "high"),
]


def congestion_ratio(current_speed_kmph: float, free_flow_speed_kmph: float) -> float:
    """How fast traffic moves compared with an empty road (1.0 = empty road)."""
    if free_flow_speed_kmph <= 0:
        raise ValueError("free_flow_speed_kmph must be positive")
    ratio = current_speed_kmph / free_flow_speed_kmph
    return round(min(max(ratio, 0.0), 1.0), 3)


def ratio_to_level(ratio: float, road_closure: bool = False) -> str:
    """Turn a congestion ratio into one of: low, normal, high, heavy."""
    if road_closure:
        return "heavy"
    for minimum_ratio, level in LEVEL_THRESHOLDS:
        if ratio >= minimum_ratio:
            return level
    return "heavy"
