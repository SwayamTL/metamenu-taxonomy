"""
Load the team's site sheet (Ahrefs numbers, one CSV per domain) into site_stats, one row per month.

Usage:
    (DATABASE_URL comes from .env, see app/config.py)
    python -m app.loaders.site_sheet data/sites/overview/target.com_2024-11_2026-11.csv target.com

Input: a Google Sheet export with the columns
    Month, Total Traffic, Domain Rating, Organic Keywords, Paid Keywords, Backlinks, Referring Domains,
    Ranking Page, Category Page
Months are written "Nov 2024"; numbers may have thousands separators. The last row may be "Average": it is not
loaded, but every column's average must match it (a check that the export is complete). The file names no
domain, so it is an argument.

The sheet has no organic/paid split and no position buckets: those columns stay NULL. The site must already
exist. Re-runnable: it replaces the months the file covers for that site, whole rows (DataForSEO's columns go
back to NULL, so a row never mixes two sources). Other months are kept. Any problem stops the load before
anything is written.
"""
import csv
import sys
from datetime import datetime

import psycopg

from app.config import settings

SOURCE = "Ahrefs (team site sheet)"

# CSV header → site_stats column, in the order they are written.
COLUMNS = {
    "Total Traffic": "total_traffic",
    "Domain Rating": "domain_rating",
    "Organic Keywords": "organic_keywords",
    "Paid Keywords": "paid_keywords",
    "Backlinks": "backlinks",
    "Referring Domains": "referring_domains",
    "Ranking Page": "ranking_pages",
    "Category Page": "category_pages",
}


def number(value: str) -> int:
    v = value.strip().replace(",", "")
    if not v.isdigit():
        raise ValueError(f"not a whole number: {value!r}")
    return int(v)


def read(path):
    """Validate the whole file and return {month: (values in COLUMNS order)}."""
    rows, average, problems = {}, None, []
    try:
        reader = csv.DictReader(open(path, encoding="utf-8-sig", newline=""))
        header = [h.strip() for h in (reader.fieldnames or [])]
    except OSError as e:
        sys.exit(f"Nothing loaded. Can't read {path}: {e}")
    missing = [h for h in ["Month", *COLUMNS] if h not in header]
    if missing:
        sys.exit(f"Nothing loaded. {path}: missing columns {missing} (found {header})")

    for line, raw in enumerate(reader, start=2):
        r = {(k or "").strip(): (v or "") for k, v in raw.items()}
        label = r["Month"].strip()
        try:
            values = tuple(number(r[h]) for h in COLUMNS)
        except ValueError as e:
            problems.append(f"line {line} ({label}): {e}")
            continue
        if label.lower() == "average":
            average = values
            continue
        try:
            month = datetime.strptime(label, "%b %Y").date()
        except ValueError:
            problems.append(f"line {line}: month {label!r} is not like 'Nov 2024'")
            continue
        if month in rows:
            problems.append(f"line {line}: {label} appears twice")
        if not 0 <= values[1] <= 100:
            problems.append(f"line {line} ({label}): Domain Rating {values[1]} is not 0-100")
        rows[month] = values

    if not rows:
        problems.append("no months in the file")
    if average and rows:
        for i, h in enumerate(COLUMNS):
            mean = sum(v[i] for v in rows.values()) / len(rows)
            if abs(mean - average[i]) > 1:
                problems.append(f"Average row: {h} is {average[i]:,} but the months average {mean:,.0f}")
    if problems:
        sys.exit("Nothing loaded. Fix these first:\n  " + "\n  ".join(problems[:20]))
    return rows


def load(path, domain):
    rows = read(path)
    domain = domain.strip().lower()
    with psycopg.connect(settings.database_url) as conn, conn.cursor() as cur:
        site = cur.execute("SELECT id FROM sites WHERE domain_name = %s", (domain,)).fetchone()
        if not site:
            sys.exit(f"Nothing loaded. Site {domain} is not in the database yet (load its pages first)")
        cols = list(COLUMNS.values())
        cur.executemany(
            f"""INSERT INTO site_stats (site_id, month, source, {", ".join(cols)})
                VALUES (%s, %s, %s, {", ".join(["%s"] * len(cols))})
                ON CONFLICT (site_id, month) DO UPDATE SET
                  source = EXCLUDED.source, {", ".join(f"{c} = EXCLUDED.{c}" for c in cols)},
                  organic_traffic = NULL, organic_traffic_cost = NULL, paid_traffic = NULL,
                  paid_traffic_cost = NULL, organic_pos_1 = NULL, organic_pos_2_3 = NULL,
                  organic_pos_4_10 = NULL, organic_pos_11_100 = NULL, created_at = now()""",
            [(site[0], m, SOURCE, *v) for m, v in sorted(rows.items())])
        months = sorted(rows)
        print(f"{domain}: {len(months)} months ({months[0]:%Y-%m} to {months[-1]:%Y-%m}) from the site sheet")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    load(sys.argv[1], sys.argv[2])
