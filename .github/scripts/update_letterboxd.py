"""Fetch the public Letterboxd RSS feed and write _data/letterboxd.json.

Run by .github/workflows/letterboxd.yml once a day. Uses `letterboxd_username`
from _config.yml. No API key needed: the RSS feed is public.
"""

import html
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "_data" / "letterboxd.json"
MAX_ITEMS = 30

NS = {"lb": "https://letterboxd.com", "tmdb": "https://themoviedb.org"}


def username():
    text = (ROOT / "_config.yml").read_text(encoding="utf-8")
    m = re.search(r'^letterboxd_username:\s*"?([A-Za-z0-9_-]*)"?', text, re.M)
    return m.group(1) if m else ""


def text_of(item, tag):
    el = item.find(tag, NS)
    return (el.text or "").strip() if el is not None else ""


def parse_description(raw):
    """Return (poster_url, review_text, has_spoilers) from the item's HTML."""
    poster = ""
    m = re.search(r'<img[^>]+src="([^"]+)"', raw)
    if m:
        poster = html.unescape(m.group(1))

    paragraphs = []
    for p in re.findall(r"<p>(.*?)</p>", raw, re.S):
        if "<img" in p:
            continue
        t = html.unescape(re.sub(r"<br\s*/?>", "\n", p))
        t = re.sub(r"<[^>]+>", "", t).strip()
        if t:
            paragraphs.append(t)

    spoilers = False
    if paragraphs and paragraphs[0].lower().startswith("this review may contain spoilers"):
        spoilers = True
        paragraphs = paragraphs[1:]
    # Entries without a review only say "Watched on <date>."
    if len(paragraphs) == 1 and re.match(r"^Watched on ", paragraphs[0]):
        paragraphs = []

    return poster, "\n\n".join(paragraphs), spoilers


def main():
    user = username()
    if not user:
        print("letterboxd_username is empty in _config.yml; skipping.")
        return

    req = urllib.request.Request(
        f"https://letterboxd.com/{user}/rss/",
        headers={"User-Agent": "personal-site-feed-sync/1.0"},
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        root = ET.fromstring(r.read())

    films = []
    for item in root.iter("item"):
        title = text_of(item, "lb:filmTitle")
        if not title:  # lists and other non-film entries
            continue
        rating = text_of(item, "lb:memberRating")
        poster, review, spoilers = parse_description(text_of(item, "description"))
        films.append({
            "title": title,
            "year": text_of(item, "lb:filmYear"),
            "watched": text_of(item, "lb:watchedDate"),
            "rating": float(rating) if rating else None,
            "liked": text_of(item, "lb:memberLike") == "Yes",
            "rewatch": text_of(item, "lb:rewatch") == "Yes",
            "url": text_of(item, "link"),
            "poster": poster,
            "review": review,
            "spoilers": spoilers,
        })

    films.sort(key=lambda f: f["watched"], reverse=True)
    films = films[:MAX_ITEMS]

    data = {"username": user, "films": films}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    new = json.dumps(data, ensure_ascii=False, indent=1) + "\n"
    if OUT.exists() and OUT.read_text(encoding="utf-8") == new:
        print("No changes.")
        return
    OUT.write_text(new, encoding="utf-8")
    print(f"films={len(films)} reviews={sum(1 for f in films if f['review'])}")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # make the Action fail with a readable message
        sys.exit(f"Letterboxd sync failed: {e}")
