"""
levels.py: turns a congestion ratio into one of four levels.

Who calls this:  the collector, the API services and the ML code.
Why it exists:   one single definition of "how bad is the traffic", so they can
                 never disagree.

    ratio          level     on the website
    0.80 and up    low       Free flow
    0.60 to 0.80   normal    Moderate
    0.40 to 0.60   high      Slow
    under 0.40     heavy     Jammed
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
    # ratios are saved and sent with 3 decimals: judge that number, or 0.5996 would be
    # sent as 0.6 with the level below 0.6
    ratio = round(ratio, 3)
    for minimum_ratio, level in LEVEL_THRESHOLDS:
        if ratio >= minimum_ratio:
            return level
    return "heavy"
