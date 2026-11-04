"""Refresh data/players.json from Transfermarkt player IDs."""

import argparse
import asyncio
import json
import os
import re
import sys
import tempfile
from pathlib import Path

from transfermarkt_api import Transfermarkt, TransfermarktError

PROJECT_ROOT = Path(__file__).resolve().parents[1]
PLAYER_ID_PATTERN = re.compile(r"^\d+$")


def read_player_ids(path: Path) -> list[str]:
    """Read unique numeric player IDs, preserving their order in the file."""
    player_ids: list[str] = []
    seen: set[str] = set()

    for line_number, raw_line in enumerate(
        path.read_text(encoding="utf-8").splitlines(), start=1
    ):
        player_id = raw_line.strip()
        if not player_id or player_id.startswith("#"):
            continue
        if not PLAYER_ID_PATTERN.fullmatch(player_id):
            raise ValueError(
                f"{path}:{line_number}: expected a numeric Transfermarkt player ID"
            )
        if player_id not in seen:
            player_ids.append(player_id)
            seen.add(player_id)

    if not player_ids:
        raise ValueError(f"No player IDs found in {path}")
    return player_ids


async def fetch_players(player_ids: list[str], language: str) -> list[dict]:
    """Fetch complete player profiles using the requested Transfermarkt language."""
    async with Transfermarkt(language=language) as transfermarkt:
        players = []
        for player_id in player_ids:
            profile = await transfermarkt.player_profile(player_id)
            player = profile.model_dump(mode="json", by_alias=True)
            transfer_history = await transfermarkt.player_transfers(player_id)
            player["transferHistory"] = transfer_history.model_dump(
                mode="json", by_alias=True
            )
            players.append(player)
    return players


async def fetch_languages(
    player_ids: list[str], languages: list[str]
) -> dict[str, list[dict]]:
    """Fetch profiles for each requested language."""
    return {
        language: await fetch_players(player_ids, language) for language in languages
    }


def read_existing_players(path: Path) -> dict[str, list[dict]]:
    """Read translated profiles, migrating the previous German-only array."""
    if not path.exists():
        return {"de": [], "en": []}

    try:
        players = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as error:
        raise ValueError(f"{path} does not contain valid JSON") from error

    if isinstance(players, list):
        return {"de": players, "en": []}
    if isinstance(players, dict) and all(
        isinstance(players.get(language), list) for language in ("de", "en")
    ):
        return players
    raise ValueError(
        f"{path} must contain a player array or an object with de and en arrays"
    )


def write_players(path: Path, players: dict[str, list[dict]]) -> None:
    """Replace the output JSON atomically so a failed refresh cannot truncate it."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary_path: str | None = None

    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            dir=path.parent,
            prefix=f".{path.name}.",
            suffix=".tmp",
            delete=False,
        ) as temporary_file:
            temporary_path = temporary_file.name
            json.dump(players, temporary_file, ensure_ascii=False, indent=2)
            temporary_file.write("\n")
        os.replace(temporary_path, path)
    finally:
        if temporary_path and os.path.exists(temporary_path):
            os.unlink(temporary_path)


def parse_args() -> argparse.Namespace:
    """Parse command-line options."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--language",
        choices=("de", "en", "both"),
        default="both",
        help="language to refresh (default: both; other language data is preserved)",
    )
    parser.add_argument(
        "--ids",
        type=Path,
        default=PROJECT_ROOT / "tools" / "ids.txt",
        help="text file with one player ID per line",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=PROJECT_ROOT / "data" / "players.json",
        help="path for the fetched player profiles",
    )
    return parser.parse_args()


def main() -> int:
    """Refresh the player data file."""
    args = parse_args()
    try:
        player_ids = read_player_ids(args.ids)
        players_by_language = read_existing_players(args.output)
        languages = ["de", "en"] if args.language == "both" else [args.language]
        players_by_language.update(asyncio.run(fetch_languages(player_ids, languages)))
        write_players(args.output, players_by_language)
    except (OSError, ValueError, TransfermarktError) as error:
        print(f"Could not refresh player data: {error}", file=sys.stderr)
        return 1

    refreshed_count = sum(len(players_by_language[language]) for language in languages)
    print(
        f"Updated {args.output} with {refreshed_count} profiles ({', '.join(languages)})."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
