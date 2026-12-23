"""
train_models.py: trains the 4 models, prints the comparison table and saves the champion.

Who calls this:  you, by hand (run from backend/):
                   python -m scripts.train_models             train, print, save champion
                   python -m scripts.train_models --dry-run   train and print only
                   python -m scripts.train_models --weekly    retrain if due (see below)
                   python -m scripts.train_models --dry-run --last-day 2026-12-22
                                                  stop at that IST day (any mode)
                 and .github/workflows/train.yml every night with --weekly.
Why it exists:   one command for the whole ML pipeline (docs/specs/phase-5, phase-7).

--weekly does nothing until it is due, so it is safe to run every night:
  - no champion yet: trains the first one once there are 14 days of data ("first");
  - champion younger than ~7 days: "not due";
  - otherwise: retrain, test old and new on the days since the last training (the
    new models walk forward through them in windows), and replace the champion only
    if the new pick's average error is at least as low ("promoted"/"kept").
Only complete IST days are used: today's partial day is left out.
"""

import argparse
import logging
import sys
from datetime import UTC, date, datetime, timedelta

import pandas as pd
from pymongo.errors import PyMongoError

from app.config import settings
from app.ml import model_store
from app.ml.champion import build_card, model_size_mb, pick_and_refit
from app.ml.dataset import days_with_data, load_training_data
from app.ml.evaluate import LEVEL_ORDER
from app.ml.models import MODEL_LABELS
from app.ml.train import score_on_windows, train_and_compare
from app.timeutil import today_local
from scripts.production import add_production_flag, may_write

logger = logging.getLogger(__name__)

RETRAIN_AFTER = timedelta(days=6, hours=12)  # just under a week: runs can start late
MIN_NEW_DAYS = 3
MAX_TRAINING_DAYS = 180  # keeps training fast and models compact over multi-year runs
MAX_RETRAIN_TEST_DAYS = 14  # leaves enough older days to learn from


def print_table(run: dict, champion: str) -> None:
    """The comparison of all four models: averages over the test windows, then each window."""
    windows = len(run["windows"])
    print(
        f"\n{'model':<32}{'MAE ratio (+/- spread)':>24}{'level acc':>11}"
        f"{'macro F1':>10}{'vs baseline':>13}{'windows won':>13}"
    )
    for name, metrics in run["results"].items():
        error = f"{metrics['mae_ratio']:.3f} +/- {metrics['mae_ratio_std']:.3f}"
        if name == "baseline":
            vs, won = "-", "-"
        else:
            vs = f"{metrics['vs_baseline_pct']:+.1f}%"
            won = f"{metrics['windows_beaten']} of {windows}"
        mark = "   <- champion" if name == champion else ""
        print(
            f"{MODEL_LABELS[name]:<32}{error:>24}"
            f"{metrics['level_accuracy'] * 100:>10.1f}%{metrics['macro_f1']:>10.2f}"
            f"{vs:>13}{won:>13}{mark}"
        )
    print(
        "\nMAE ratio per test window (each model learned only from the days before it):"
    )
    labels = [
        w["from"][5:] if w["from"] == w["to"] else f"{w['from'][5:]}..{w['to'][5:]}"
        for w in run["results"]["baseline"]["per_window"]
    ]
    print(f"{'':<32}" + "".join(f"{label:>13}" for label in labels))
    for name, metrics in run["results"].items():
        print(
            f"{MODEL_LABELS[name]:<32}"
            + "".join(f"{w['mae_ratio']:>13.3f}" for w in metrics["per_window"])
        )


def print_card(card: dict) -> None:
    """Confusion matrix and the inputs the champion relies on most."""
    print("\nChampion confusion matrix (rows = real level, columns = predicted):")
    print(f"{'':<8}" + "".join(f"{level:>8}" for level in LEVEL_ORDER))
    for level, row in zip(LEVEL_ORDER, card["confusion_matrix"], strict=True):
        print(f"{level:<8}" + "".join(f"{count:>8}" for count in row))
    top = ", ".join(
        f"{item['feature']} {item['importance']:.3f}"
        for item in card["feature_importance"][:6]
    )
    print(f"Top inputs: {top}")


def describe_data(data: pd.DataFrame, run: dict) -> None:
    """One line about the training data and one about the test windows."""
    windows = run["windows"]
    lengths = sorted({len(window) for window in windows})
    length_label = (
        f"{lengths[0]} day(s)"
        if len(lengths) == 1
        else f"{lengths[0]}-{lengths[-1]} day(s)"
    )
    print(
        f"Training data: {min(data['local_date'])} -> {max(data['local_date'])} "
        f"({days_with_data(data)} full days, {len(data):,} rows, "
        f"{data['hotspot_id'].nunique()} junctions)"
    )
    print(
        f"Test windows: {len(windows)} x {length_label}, "
        f"{windows[0][0]} ... {windows[-1][-1]}, walking forward; "
        f"settings tuned on the {run['train_days']} days before them"
    )


def train_and_save(
    data: pd.DataFrame,
    run: dict,
    picked: tuple[str, object],
    save: bool,
    notes: str,
    make_champion: bool = True,
) -> str | None:
    """Print the comparison for the picked model and (if save) store it. Returns the version."""
    name, model = picked
    print_table(run, name)
    card = build_card(name, run, data, notes=notes)
    print_card(card)
    size = model_size_mb(model)
    if not save:
        print(f"Model size: {size:.1f} MB. Dry run: nothing saved.")
        return None
    card["version"] = model_store.next_version(name, today_local())
    model_store.save_model(model, card)
    if make_champion:
        model_store.set_champion(card["version"])
    status = "champion" if make_champion else "saved, not champion"
    print(f"Model size: {size:.1f} MB. Saved as {card['version']} ({status}).")
    return card["version"]


def load_complete_days(last_day: date | None = None) -> pd.DataFrame:
    """Up to MAX_TRAINING_DAYS of complete IST readings ending on last_day (default: yesterday)."""
    end = check_last_day(last_day)
    first = end - timedelta(days=MAX_TRAINING_DAYS - 1)
    return load_training_data(first_day=first, last_day=end)


def check_last_day(last_day: date | None) -> date:
    """The newest day to train on: last_day, or yesterday. Today is never complete."""
    yesterday = today_local() - timedelta(days=1)
    if last_day is None:
        return yesterday
    if last_day > yesterday:
        raise ValueError(
            f"--last-day {last_day} is not over yet (IST); use {yesterday} or earlier."
        )
    return last_day


def weekly_retrain(quick: bool = False, last_day: date | None = None) -> str:
    """Retrain if due. Returns "waiting", "first", "not due", "promoted" or "kept"."""
    champion_model, champion_card = model_store.load_champion()
    if champion_card is None:
        return first_training(quick, last_day)

    # Due a week after the NEWEST model, whether it won or not. Counted from the
    # champion, a model that lost would be trained again the very next day.
    newest = model_store.list_models()[0]
    age = datetime.now(UTC) - newest["created_at"].replace(tzinfo=UTC)
    if age < RETRAIN_AFTER:
        print(f"Newest model {newest['version']} is {age.days} days old: not due.")
        return "not due"
    return challenge_champion(champion_model, champion_card, quick, last_day)


def first_training(quick: bool, last_day: date | None) -> str:
    """Nothing is trained yet: train once there are 14 full days. The winner is champion."""
    data = load_complete_days(last_day)
    full_days = days_with_data(data)
    if full_days < settings.min_training_days:
        print(f"Waiting for data: {full_days} of {settings.min_training_days} days.")
        return "waiting"
    run = train_and_compare(data, quick=quick)
    describe_data(data, run)
    picked = pick_and_refit(run, data)
    train_and_save(data, run, picked, save=True, notes="First training")
    return "first"


def challenge_champion(
    champion_model: object, champion_card: dict, quick: bool, last_day: date | None
) -> str:
    """Train again, and replace the champion only if the new pick is at least as good.

    Both are tested on the days since the champion was trained: neither has seen them.
    """
    data = load_complete_days(last_day)
    trained_to = date.fromisoformat(champion_card["training_data"]["to"])
    test_from = trained_to + timedelta(days=1)
    if not data.empty:
        # at most the newest 14 days, or a champion that keeps winning would leave
        # less and less room to learn from
        newest_day = max(data["local_date"])
        earliest = newest_day - timedelta(days=MAX_RETRAIN_TEST_DAYS - 1)
        test_from = max(test_from, earliest)
    new_days = days_with_data(data, since=test_from)
    if new_days < MIN_NEW_DAYS:
        print(f"Only {new_days} new days since {test_from}; keeping the champion.")
        return "kept"

    run = train_and_compare(data, quick=quick, test_from=test_from)
    describe_data(data, run)
    picked = pick_and_refit(run, data)
    new_error = run["results"][picked[0]]["mae_ratio"]
    if champion_card["model_name"] == "baseline":
        # the website works a baseline champion out again every day, like this run did
        old_error = run["results"]["baseline"]["mae_ratio"]
    else:
        old_error = score_on_windows(champion_model, run)["mae_ratio"]

    promoted = new_error <= old_error
    note = (
        f"Weekly retrain: {'promoted' if promoted else 'not promoted'} "
        f"({new_error:.3f} vs current {old_error:.3f} on {run['test_days']} new days)"
    )
    print(note)
    train_and_save(data, run, picked, save=True, notes=note, make_champion=promoted)
    removed = model_store.cleanup_old_models()
    if removed:
        print(f"Cleaned up {removed} old model files.")
    return "promoted" if promoted else "kept"


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Train and compare the forecast models."
    )
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true", help="train and print only")
    mode.add_argument("--weekly", action="store_true", help="retrain only if due")
    parser.add_argument(
        "--force", action="store_true", help="train even with fewer than 14 days"
    )
    parser.add_argument("--quick", action="store_true", help="tiny grids (tests)")
    parser.add_argument(
        "--last-day",
        type=date.fromisoformat,
        help="newest IST day to train on, YYYY-MM-DD (default: yesterday)",
    )
    add_production_flag(parser)
    args = parser.parse_args()
    if not args.dry_run and not may_write(args):
        return 1
    logging.basicConfig(
        level=settings.log_level, format="%(levelname)s %(name)s: %(message)s"
    )

    try:
        check_last_day(args.last_day)
    except ValueError as error:
        print(error)
        return 1

    try:
        if args.weekly:
            print(f"Result: {weekly_retrain(quick=args.quick, last_day=args.last_day)}")
            return 0

        data = load_complete_days(args.last_day)
        full_days = days_with_data(data)
        if full_days < settings.min_training_days and not args.force:
            print(
                f"Only {full_days} of {settings.min_training_days} days of data. "
                "Wait, or use --force to try anyway (results will be noisy)."
            )
            return 1
        try:
            run = train_and_compare(data, quick=args.quick)
        except ValueError as error:  # too few days for even one test window
            print(error)
            return 1
        describe_data(data, run)
        picked = pick_and_refit(run, data)
        train_and_save(
            data, run, picked, save=not args.dry_run, notes="Trained by hand"
        )
        return 0
    except PyMongoError as error:
        logger.error("MongoDB error (%s)", type(error).__name__)
        return 1


if __name__ == "__main__":
    sys.exit(main())
