# MLO Sports website

A German-first, mobile-first static site for GitHub Pages. It uses the player profiles in `data/players.json` and the transfer history stored with each profile.

## Preview locally

From the project directory, run:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Player data

The site reads the German profiles from `data/players.json`. Refresh profiles and transfer histories with the `transfermarkt-api` checkout and Python environment installed on your machine, for example:

```sh
PYTHONPATH=../transfermarkt-api ../transfermarkt-api/.venv/bin/python tools/fetch_players.py
```

Adjust the paths if your API checkout or virtual environment is elsewhere.

## GitHub Pages

The workflow in `.github/workflows/pages.yml` builds and deploys the site when changes are pushed to `main`. It also refreshes player data weekly (Sunday at 06:30 UTC) and when manually started from GitHub Actions; those runs install `transfermarkt-api`, update `data/players.json`, and commit it if it changed. In the repository's **Settings → Pages**, select **GitHub Actions** as the deployment source.

The build publishes only the six HTML pages, `assets/`, and `data/`; it does not publish the concept PDF or the player-ID input file.

## Before publishing

- Replace the draft homepage and service copy with approved agency text.
- Add the real contact email to `contactEmail` in `data/site-config.json` to enable the player video-material request buttons.
- Add MLO Sports-approved descriptions to `playerPlayingStyles` in `data/site-config.json`, keyed by player ID, to show each player's playing style and strengths. Base these on verified scouting observations; empty entries are not shown.
- Use only player photos for which MLO Sports has permission. Keep approved local images in `assets/player-photos/` and map player IDs to their paths in `approvedPlayerImages`.
- Confirm Transfermarkt's terms allow the intended use of player data and links.
- Complete the marked contact and provider details in the Impressum and Datenschutzerklärung, and have both reviewed before publication. They are drafts until then.
