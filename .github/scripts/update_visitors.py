"""Fetch visitor stats from GoatCounter and write assets/data/visitors.json.

Run by .github/workflows/visitors.yml once a day.
Needs the GOATCOUNTER_TOKEN env var (repo secret) and `goatcounter_code`
in _config.yml. Optional GOATCOUNTER_START (YYYY-MM-DD) sets the first day counted.
Only country-level data is stored.
"""

import csv
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "data" / "visitors.json"
CENTROIDS = Path(__file__).with_name("country-centroids.csv")


def fail(msg):
    # "::error::" shows the message as a public annotation on the Actions run.
    print(f"::error::{msg}")
    sys.exit(1)


def site_code():
    text = (ROOT / "_config.yml").read_text(encoding="utf-8")
    m = re.search(r'^goatcounter_code:\s*"?([A-Za-z0-9-]*)"?', text, re.M)
    return m.group(1) if m else ""


def main():
    code = site_code()
    token = os.environ.get("GOATCOUNTER_TOKEN", "")
    if not code:
        print("goatcounter_code is empty in _config.yml; skipping.")
        return
    if not token:
        fail(
            "GOATCOUNTER_TOKEN is empty. Add it under Settings → Secrets and variables → "
            "Actions → Repository secrets (not Environment secrets), named exactly GOATCOUNTER_TOKEN."
        )

    base = f"https://{code}.goatcounter.com/api/v0"
    start = (os.environ.get("GOATCOUNTER_START") or "2020-01-01").strip()
    params = {
        "start": f"{start}T00:00:00Z",
        # The API wants times rounded to the hour.
        "end": (dt.datetime.now(dt.timezone.utc).replace(minute=0, second=0, microsecond=0)
                + dt.timedelta(hours=1)).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }

    def get(path, extra=None):
        q = urllib.parse.urlencode({**params, **(extra or {})})
        req = urllib.request.Request(
            f"{base}{path}?{q}",
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json",
                     "User-Agent": "personal-site-stats-sync/1.0"},
        )
        # GoatCounter sometimes answers 404/5xx or resets the connection for a moment;
        # retry with backoff before giving up.
        for attempt in range(5):
            try:
                with urllib.request.urlopen(req, timeout=30) as r:
                    return json.load(r)
            except urllib.error.HTTPError as e:
                if attempt == 4 or e.code not in (404, 429, 500, 502, 503, 504):
                    raise
            except (urllib.error.URLError, ConnectionError, TimeoutError):
                if attempt == 4:
                    raise
            time.sleep(20 * (attempt + 1))

    total = int(get("/stats/total").get("total", 0))

    rows, offset = [], 0
    for _ in range(20):  # at most 2000 locations
        page = get("/stats/locations", {"limit": 100, "offset": offset})
        rows += page.get("stats") or []
        if not page.get("more"):
            break
        offset += 100

    centroids, by_name = {}, {}
    with CENTROIDS.open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            try:
                centroids[r["country"]] = (float(r["latitude"]), float(r["longitude"]), r["name"])
                by_name[r["name"].lower()] = r["country"]
            except (KeyError, ValueError):
                continue

    counts = {}
    for s in rows:
        cc = (s.get("id") or "").upper()[:2]  # "US-CA" -> "US"
        if cc not in centroids:
            cc = by_name.get((s.get("name") or "").lower(), "")
        if cc:
            counts[cc] = counts.get(cc, 0) + int(s.get("count") or 0)

    points = [
        {"code": cc, "name": centroids[cc][2], "count": n,
         "lat": round(centroids[cc][0], 2), "lng": round(centroids[cc][1], 2)}
        for cc, n in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))
        if n > 0
    ]

    data = {
        "total": total,
        "countries": len(points),
        "updated": dt.date.today().isoformat(),
        "points": points,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"total={total} countries={len(points)}")


if __name__ == "__main__":
    try:
        main()
    except urllib.error.HTTPError as e:
        fail(f"GoatCounter API error {e.code} for {e.url.split('?')[0]}: {e.read()[:300].decode('utf-8', 'replace')}")
    except Exception as e:
        fail(f"GoatCounter sync failed: {e!r}")
