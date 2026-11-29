"""Fetch the public Letterboxd RSS feed.

Writes:
- _data/letterboxd.json: recent films for the "Recently watched" row.
- _blog/letterboxd/<date>-<film>.md: one Blog post per review (tag: film).
  These files are generated; edits to them are overwritten on the next sync.
  Old posts are kept even after they drop out of the RSS feed.

Run by .github/workflows/letterboxd.yml. Uses `letterboxd_username` from
_config.yml. No API key needed: the RSS feed is public.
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
POSTS = ROOT / "_blog" / "letterboxd"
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


def review_html(text):
    """Plain review text -> escaped HTML paragraphs (also safe from Liquid)."""
    out = []
    for para in text.split("\n\n"):
        lines = [html.escape(line) for line in para.split("\n")]
        out.append("<p>" + "<br>\n".join(lines) + "</p>")
    body = "\n\n".join(out)
    return body.replace("{", "&#123;").replace("}", "&#125;").replace("%", "&#37;")


def write_posts(films):
    """Create/update one Blog post per film that has a review. Returns count written."""
    POSTS.mkdir(parents=True, exist_ok=True)
    written = 0
    for f in films:
        if not f["review"] or not f["watched"]:
            continue
        slug = f["url"].rstrip("/").split("/")[-1] or re.sub(r"[^a-z0-9]+", "-", f["title"].lower()).strip("-")
        if f["rewatch"]:
            slug += f"-{f['watched']}"  # keep URLs unique when a film is logged again
        path = POSTS / f"{f['watched']}-{slug}.md"
        first_line = f["review"].split("\n")[0]
        description = first_line[:90] + ("…" if len(first_line) > 90 else "")
        fm = {
            "title": f"{f['title']} ({f['year']})" if f["year"] else f["title"],
            "date": f["watched"],
            "tags": ["film", "letterboxd"],
            "description": description,
            "source": "letterboxd",
            "film_title": f["title"],
            "film_year": f["year"],
            "rating": f["rating"],
            "liked": f["liked"],
            "rewatch": f["rewatch"],
            "spoilers": f["spoilers"],
            "poster": f["poster"],
            "letterboxd_url": f["url"],
        }
        if re.search(r"[\u3400-\u9fff]", f["review"]):
            fm["lang"] = "zh-Hant"
        # JSON values are valid YAML scalars, so dump each one as JSON.
        lines = ["---", "# Generated from Letterboxd by .github/scripts/update_letterboxd.py — edits are overwritten."]
        for k, v in fm.items():
            if k == "date":
                lines.append(f"date: {v}")
            else:
                lines.append(f"{k}: {json.dumps(v, ensure_ascii=False)}")
        lines += ["---", "", review_html(f["review"]), ""]
        content = "\n".join(lines)
        if not path.exists() or path.read_text(encoding="utf-8") != content:
            path.write_text(content, encoding="utf-8")
            written += 1
    return written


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

    posts = write_posts(films)

    data = {"username": user, "films": films}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    new = json.dumps(data, ensure_ascii=False, indent=1) + "\n"
    if not OUT.exists() or OUT.read_text(encoding="utf-8") != new:
        OUT.write_text(new, encoding="utf-8")
    print(f"films={len(films)} reviews={sum(1 for f in films if f['review'])} posts_written={posts}")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # make the Action fail with a readable message
        print(f"::error::Letterboxd sync failed: {e!r}")
        sys.exit(1)
