"""Refresh data/players.json from Transfermarkt player IDs."""

import argparse
import asyncio
import json
import os
import re
import sys
import tempfile
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen

import httpx
from transfermarkt_api import Transfermarkt, TransfermarktError

PROJECT_ROOT = Path(__file__).resolve().parents[1]
PLAYER_ID_PATTERN = re.compile(r"^\d+$")
PLAYER_PROFILE_LINK_PATTERN = re.compile(r"/profil/spieler/(\d+)(?:/|$)")
AGENCY_URL = "https://www.transfermarkt.com/mlo-sports/beraterfirma/berater/16213"
ACCEPT_LANGUAGES = {
    "de": "de-DE,de;q=0.9",
    "en": "en-US,en;q=0.9",
}


class LanguageTransport(httpx.AsyncBaseTransport):
    """Set the display language for Transfermarkt's JSON API responses."""

    def __init__(self, language: str) -> None:
        try:
            self._accept_language = ACCEPT_LANGUAGES[language]
        except KeyError as error:
            raise ValueError(f"Unsupported language: {language}") from error
        self._transport = httpx.AsyncHTTPTransport()

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        request.headers["Accept-Language"] = self._accept_language
        return await self._transport.handle_async_request(request)

    async def aclose(self) -> None:
        await self._transport.aclose()


class AgencyPageParser(HTMLParser):
    """Collect player profile IDs and paginated agency-list links."""

    def __init__(self) -> None:
        super().__init__()
        self.player_ids: list[str] = []
        self.page_links: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag != "a":
            return

        href = dict(attrs).get("href")
        if not href:
            return

        player_match = PLAYER_PROFILE_LINK_PATTERN.search(href)
        if player_match:
            self.player_ids.append(player_match.group(1))
        if "spieler/page/" in href:
            self.page_links.append(href)


def fetch_agency_player_ids(url: str) -> list[str]:
    """Fetch unique player IDs listed on an agency page, including its other pages."""
    agency = urlsplit(url)
    if agency.scheme not in ("http", "https") or not agency.netloc:
        raise ValueError(f"Invalid agency URL: {url}")

    page_urls = [url]
    visited: set[str] = set()
    player_ids: list[str] = []
    seen_player_ids: set[str] = set()

    while page_urls:
        page_url = page_urls.pop(0)
        if page_url in visited:
            continue
        visited.add(page_url)

        request = Request(
            page_url,
            headers={"User-Agent": "MLO-Sports player-data refresh"},
        )
        with urlopen(request, timeout=30) as response:
            page = response.read().decode(
                response.headers.get_content_charset() or "utf-8"
            )

        parser = AgencyPageParser()
        parser.feed(page)
        for player_id in parser.player_ids:
            if player_id not in seen_player_ids:
                player_ids.append(player_id)
                seen_player_ids.add(player_id)

        for page_link in parser.page_links:
            next_url = urljoin(page_url, page_link)
            next_page = urlsplit(next_url)
            if (
                next_page.scheme in ("http", "https")
                and next_page.netloc == agency.netloc
                and next_page.path == agency.path
                and next_url not in visited
            ):
                page_urls.append(next_url)

    if not player_ids:
        raise ValueError(f"No player IDs found on agency page {url}")
    return player_ids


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
    async with Transfermarkt(transport=LanguageTransport(language)) as transfermarkt:
        players = []
        for player_id in player_ids:
            profile = await transfermarkt.player_profile(player_id)
            player = profile.model_dump(mode="json", by_alias=True)
            profile_url = urlsplit(player["url"])
            if language == "de" and profile_url.netloc == "www.transfermarkt.com":
                player["url"] = profile_url._replace(
                    netloc="www.transfermarkt.de"
                ).geturl()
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
        help="optional text file with one player ID per line (overrides the agency page)",
    )
    parser.add_argument(
        "--agency-url",
        default=AGENCY_URL,
        help="Transfermarkt agency page to read player IDs from",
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
        player_ids = (
            read_player_ids(args.ids)
            if args.ids
            else fetch_agency_player_ids(args.agency_url)
        )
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
