"""
Standalone scrape service — polls the backend API and triggers scrapes.

Usage:
    python -m backend.services.scrape_service          # loop mode (default)
    python -m backend.services.scrape_service --once    # single scrape, then exit
    python -m backend.services.scrape_service --backend-url http://host:8000
"""

import argparse
import time
from datetime import datetime

import requests

POLL_INTERVAL = 60        # seconds between poll checks
FULL_SCRAPE_INTERVAL = 900  # 15 minutes


def ts() -> str:
    return datetime.now().strftime("[%H:%M:%S]")


def poll(backend_url: str) -> dict | None:
    try:
        resp = requests.get(f"{backend_url}/api/poll", timeout=15)
        resp.raise_for_status()
        data = resp.json()
        archived = data.get("archived", 0)
        archived_msg = f", {archived} archived" if archived else ""
        print(f"{ts()} Poll: {data.get('new_count', 0)} new{archived_msg}")
        return data
    except requests.RequestException as exc:
        print(f"{ts()} Poll failed: {exc}")
        return None


def scrape(backend_url: str) -> dict | None:
    try:
        print(f"{ts()} Scraping...")
        resp = requests.post(f"{backend_url}/api/scrape", timeout=120)
        resp.raise_for_status()
        data = resp.json()
        print(
            f"{ts()} Done: {data.get('scraped', 0)} campaigns "
            f"({data.get('new', 0)} new, {data.get('archived', 0)} archived)"
        )
        return data
    except requests.RequestException as exc:
        print(f"{ts()} Scrape failed: {exc}")
        return None


def run_once(backend_url: str) -> None:
    print(f"{ts()} Running single scrape against {backend_url}")
    scrape(backend_url)


def run_loop(backend_url: str) -> None:
    print(f"{ts()} Starting scrape service (poll every {POLL_INTERVAL}s, full scrape every {FULL_SCRAPE_INTERVAL}s)")
    print(f"{ts()} Backend: {backend_url}")
    last_full_scrape = 0.0

    while True:
        poll_result = poll(backend_url)

        should_scrape = False
        if poll_result and poll_result.get("has_new"):
            should_scrape = True
        elif time.time() - last_full_scrape >= FULL_SCRAPE_INTERVAL:
            print(f"{ts()} {FULL_SCRAPE_INTERVAL}s since last full scrape — triggering")
            should_scrape = True

        if should_scrape:
            result = scrape(backend_url)
            if result is not None:
                last_full_scrape = time.time()

        time.sleep(POLL_INTERVAL)


def main() -> None:
    parser = argparse.ArgumentParser(description="CR Farm scrape service")
    parser.add_argument("--once", action="store_true", help="Run a single scrape and exit")
    parser.add_argument("--backend-url", default="http://localhost:8000", help="Backend API URL")
    args = parser.parse_args()

    if args.once:
        run_once(args.backend_url)
    else:
        run_loop(args.backend_url)


if __name__ == "__main__":
    main()
