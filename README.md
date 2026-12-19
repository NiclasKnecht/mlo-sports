# mlo sports website

A German-first, mobile-first static site for GitHub Pages. It uses the player profiles in `data/players.json` and the transfer history stored with each profile.

## Preview locally

From the project directory, run:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Player data

The site reads the German profiles from `data/players.json`. Refresh profiles and transfer histories with `transfermarkt-api` 5.x installed in your Python environment, for example:

```sh
PYTHONPATH=../transfermarkt-api ../transfermarkt-api/.venv/bin/python tools/fetch_players.py
```

By default, the script reads player IDs from the mlo sports agency page on Transfermarkt, including additional listing pages when present. `tools/ids.txt` is no longer needed for normal refreshes; pass `--ids tools/ids.txt` to use a manually maintained list instead, or `--agency-url URL` to read another agency page.

Each refresh replaces the selected language's current player list rather than appending to it; an unselected language is preserved. The replacement is atomic, and `updatedAt` values are included from the fetched profile data.

## GitHub Pages

The workflow in `.github/workflows/pages.yml` builds and deploys the site when changes are pushed to `main`. It also refreshes player data weekly (Sunday at 06:30 UTC) and when manually started from GitHub Actions; those runs install `transfermarkt-api` 5.x, fetch the current agency roster, update `data/players.json`, and commit it if it changed. Push-triggered runs deploy the checked-in data without refreshing it. If Transfermarkt blocks the request or no player IDs can be parsed, the refresh fails rather than writing an empty roster. In the repository's **Settings → Pages**, select **GitHub Actions** as the deployment source.

The build publishes only the six HTML pages, `assets/`, and `data/`; it does not publish the concept PDF or the player-ID input file.

## Before publishing

- Replace the draft homepage and service copy with approved agency text.
- Add the real contact email to `contactEmail` in `data/site-config.json` to enable the player video-material request buttons.
- Add mlo sports-approved descriptions to `playerPlayingStyles` in `data/site-config.json`, keyed by player ID, to show each player's playing style and strengths. Base these on verified scouting observations; empty entries are not shown.
- mlo sports has approval for the player photos it uploaded to Transfermarkt. The site displays the photo URLs from the fetched player data automatically; optional local copies in `assets/player-photos/` can override them by mapping player IDs in `approvedPlayerImages` in `data/site-config.json`.
- Confirm Transfermarkt's terms allow the intended use of player data and links.
- Have the finalized Impressum, Datenschutzerklärung and AGB reviewed before publication.
