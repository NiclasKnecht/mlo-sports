"""Assemble the static files to publish on GitHub Pages."""

import argparse
import shutil
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
HTML_FILES = (
    "index.html",
    "spieler.html",
    "services.html",
    "agb.html",
    "impressum.html",
    "datenschutz.html",
)


def build_site(output: Path) -> None:
    """Copy only public website files and data into the deployment directory."""
    output.mkdir(parents=True, exist_ok=True)
    for filename in HTML_FILES:
        shutil.copy2(PROJECT_ROOT / filename, output / filename)
    shutil.copytree(PROJECT_ROOT / "assets", output / "assets", dirs_exist_ok=True)
    shutil.copytree(PROJECT_ROOT / "data", output / "data", dirs_exist_ok=True)


def main() -> None:
    """Build the static website for hosting."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--output",
        type=Path,
        default=PROJECT_ROOT / "dist",
        help="directory for the static site output (default: dist)",
    )
    args = parser.parse_args()
    output = args.output if args.output.is_absolute() else PROJECT_ROOT / args.output
    build_site(output)
    print(f"Built GitHub Pages site in {output}")


if __name__ == "__main__":
    main()
