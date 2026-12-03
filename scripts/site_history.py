#!/usr/bin/env python3
"""
Monthly domain history from DataForSEO Labs (historical_rank_overview), for the Overview dashboard.

One call per domain returns, for each month: organic and paid keyword counts, estimated traffic (etv),
traffic cost, and keywords by position bucket. Google US, English.

Usage:
    python3 scripts/site_history.py --dry-run                     # shows the calls, spends nothing
    python3 scripts/site_history.py                               # target.com bestbuy.com walmart.com, last 24 months
    python3 scripts/site_history.py homedepot.com --months 36

Responses are cached in data/sites/historical_rank_overview/<domain>_<from>_<to>.json, so re-running
never pays twice. Delete a file to refetch. Load them with:
    uv run python -m app.loaders.site_stats data/sites/historical_rank_overview/*.json
"""
import argparse
import base64
import json
import os
import sys
import time
import urllib.error
import urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent   # the repo; credentials come from its .env
API = "https://api.dataforseo.com/v3/"
ENDPOINT = "dataforseo_labs/google/historical_rank_overview/live"
OUT = ROOT / "data" / "sites" / "historical_rank_overview"
DEFAULT_DOMAINS = ["target.com", "bestbuy.com", "walmart.com"]


def auth():
    env = {}
    p = ROOT / ".env"
    if p.exists():
        for line in p.read_text().splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip().strip('"').strip("'")
    login = os.environ.get("DATAFORSEO_LOGIN") or env.get("DATAFORSEO_LOGIN")
    pw = os.environ.get("DATAFORSEO_PASSWORD") or env.get("DATAFORSEO_PASSWORD")
    if not login or not pw:
        sys.exit("Set DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD (environment or project .env).")
    return "Basic " + base64.b64encode(f"{login}:{pw}".encode()).decode()


def post(task):
    req = urllib.request.Request(API + ENDPOINT, data=json.dumps([task]).encode(), method="POST",
                                 headers={"Authorization": auth(), "Content-Type": "application/json"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                resp = json.load(r)
            break
        except urllib.error.HTTPError as e:
            if e.code >= 500 and attempt < 3:
                time.sleep(3 * 2 ** attempt)
                continue
            sys.exit(f"HTTP {e.code}: {e.read()[:300].decode('utf-8', 'replace')}")
        except urllib.error.URLError as e:
            if attempt < 3:
                time.sleep(3 * 2 ** attempt)
                continue
            sys.exit(f"Network error: {e}")
    if resp.get("status_code") != 20000:
        sys.exit(f"{resp.get('status_code')} {resp.get('status_message')}")
    t = resp["tasks"][0]
    if t.get("status_code") != 20000:
        sys.exit(f"task failed: {t.get('status_code')} {t.get('status_message')}")
    return t


def month_start(d, back):
    """First day of the month `back` months before d's month."""
    m = d.year * 12 + d.month - 1 - back
    return date(m // 12, m % 12 + 1, 1)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("domains", nargs="*", default=DEFAULT_DOMAINS)
    ap.add_argument("--months", type=int, default=24)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    today = date.today()
    date_from = month_start(today, args.months)          # e.g. Nov 2024 when run in Nov 2026
    date_to = today
    spent = 0.0
    for domain in args.domains:
        cache = OUT / f"{domain}_{date_from:%Y-%m}_{date_to:%Y-%m}.json"
        if cache.exists():
            print(f"  cached  {cache.relative_to(ROOT)}")
            continue
        task = {"target": domain, "location_code": 2840, "language_code": "en",
                "date_from": date_from.isoformat(), "date_to": date_to.isoformat()}
        if args.dry_run:
            print(f"  [dry-run] {ENDPOINT} {json.dumps(task)}")
            continue
        t = post(task)
        spent += t.get("cost") or 0
        cache.parent.mkdir(parents=True, exist_ok=True)
        cache.write_text(json.dumps(t))
        items = (t.get("result") or [{}])[0].get("items") or []
        print(f"  fetched {domain}: {len(items)} months, cost ${t.get('cost')}")
    print(f"Total spent: ${spent:.4f}")


if __name__ == "__main__":
    main()
