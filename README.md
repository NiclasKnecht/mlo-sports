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

The workflow in `.github/workflows/pages.yml` builds and deploys the site when changes are pushed to `main`, or when manually started from GitHub Actions. In the repository's **Settings → Pages**, select **GitHub Actions** as the deployment source.

The build publishes only the five HTML pages, `assets/`, and `data/`; it does not publish the concept PDF or the player-ID input file.

## Before publishing

- Replace the draft homepage and service copy with approved agency text.
- Add the real contact email to `contactEmail` in `data/site-config.json`.
- Use only player photos for which MLO Sports has permission. Keep approved local images in `assets/player-photos/` and map player IDs to their paths in `approvedPlayerImages`.
- Confirm Transfermarkt's terms allow the intended use of player data and links.
- Replace the AGB and Impressum drafts with complete, reviewed legal content. They are not ready for publication as-is.
