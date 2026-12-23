"""
set_champion.py: lists the trained models and picks which one the website uses.

Who calls this:  you, by hand (run from backend/):
                   python -m scripts.set_champion --list
                   python -m scripts.set_champion 2027-01-03-random_forest
Why it exists:   the rollback switch. If a new champion forecasts badly, put an older
                 one back; the website picks it up within 10 minutes (or at once
                 with POST /api/admin/reload-model). Old models whose file was
                 cleaned up are listed but can't be chosen.
"""

import argparse
import sys

from app.ml import model_store
from scripts.production import add_production_flag, may_write


def print_models() -> None:
    models = model_store.list_models()
    if not models:
        print("No trained models yet: the website uses the baseline.")
        return
    print(f"{'version':<36}{'trained (UTC)':<18}{'MAE ratio':>10}  status")
    for card in models:
        own = next(
            (m for m in card.get("comparison", []) if m["name"] == card["model_name"]),
            {},
        )
        mae = f"{own['mae_ratio']:.3f}" if "mae_ratio" in own else "-"
        if card.get("is_champion"):
            status = "champion"
        elif card.get("gridfs_id") is None:
            status = "file cleaned up"
        else:
            status = ""
        print(
            f"{card['version']:<36}{card['created_at']:%Y-%m-%d %H:%M}  "
            f"{mae:>10}  {status}"
        )


def main() -> int:
    parser = argparse.ArgumentParser(description="List models or choose the champion.")
    parser.add_argument("version", nargs="?", help="the version to make champion")
    parser.add_argument("--list", action="store_true", help="list trained models")
    add_production_flag(parser)
    args = parser.parse_args()
    if args.list or not args.version:
        print_models()
        return 0
    if not may_write(args):
        return 1
    try:
        model_store.set_champion(args.version)
    except ValueError as error:
        print(error)
        return 1
    print(
        f"{args.version} is now the champion. The website switches within 10 minutes."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
