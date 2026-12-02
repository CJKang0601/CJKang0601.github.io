"""Copy posts from a Substack publication into the Blog.

Writes _blog/substack/<date>-<slug>.html, one file per post, from the public
RSS feed (<substack_url>/feed). The post body is cleaned to plain article HTML:
Substack's subscribe boxes, buttons and image toolbars are dropped.

These files are generated; edit the post on Substack instead (the next sync
overwrites local edits). Posts stay on the site after they fall out of the feed;
delete the file to remove one.

Run by .github/workflows/substack.yml. Uses `substack_url` from _config.yml;
does nothing while it is empty.
"""

import html
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[2]
POSTS = ROOT / "_blog" / "substack"
TZ = ZoneInfo("Asia/Taipei")  # same as `timezone` in _config.yml
NS = {"content": "http://purl.org/rss/1.0/modules/content/", "dc": "http://purl.org/dc/elements/1.1/"}

KEEP = {
    "p", "h1", "h2", "h3", "h4", "h5", "h6", "a", "strong", "b", "em", "i", "u", "s", "del",
    "blockquote", "ul", "ol", "li", "img", "figure", "figcaption", "br", "hr", "pre", "code",
    "sup", "sub", "table", "thead", "tbody", "tr", "th", "td", "iframe",
}
VOID = {"img", "br", "hr", "source", "input", "meta", "link", "wbr"}
DROP_TAGS = {"button", "form", "input", "svg", "script", "style", "noscript", "source"}
# Substack widgets that are not part of the article.
DROP_CLASSES = ("subscription-widget", "subscribe-widget", "button-wrapper", "image-link-expand",
                "pencraft", "share-dialog", "post-ufi", "paywall", "community-chat")
ATTRS = {"a": {"href", "id"}, "img": {"src", "alt", "width", "height"}, "iframe": {"src"},
         "li": {"id"}, "p": {"id"}, "td": {"colspan", "rowspan"}, "th": {"colspan", "rowspan"}}
IFRAME_OK = re.compile(r"^https://(www\.)?(youtube(-nocookie)?\.com/embed/|player\.vimeo\.com/video/|open\.spotify\.com/embed/)")


class Cleaner(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out = []
        self.skip = 0          # >0 while inside a dropped element
        self.stack = []        # (tag, kept?, dropped?)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in VOID:
            if not self.skip:
                self._emit_start(tag, a, void=True)
            return
        dropped = bool(self.skip) or tag in DROP_TAGS or any(c in (a.get("class") or "") for c in DROP_CLASSES)
        if tag == "iframe" and not IFRAME_OK.match(a.get("src") or ""):
            dropped = True
        if dropped:
            self.skip += 1
            self.stack.append((tag, False, True))
            return
        kept = tag in KEEP
        if kept:
            self._emit_start(tag, a)
        self.stack.append((tag, kept, False))

    def handle_startendtag(self, tag, attrs):
        if not self.skip and tag in KEEP:
            self._emit_start(tag, dict(attrs), void=True)

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        # Close up to the matching open tag (tolerates sloppy HTML).
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                for t, kept, dropped in reversed(self.stack[i:]):
                    if dropped:
                        self.skip -= 1
                    elif kept and not self.skip:
                        self.out.append(f"</{t}>")
                del self.stack[i:]
                return

    def handle_data(self, data):
        if not self.skip:
            self.out.append(html.escape(data, quote=False))

    def _emit_start(self, tag, a, void=False):
        if tag not in KEEP:
            return
        allowed = ATTRS.get(tag, set())
        parts = [tag]
        for k, v in a.items():
            if k in allowed and v is not None:
                if k in ("href", "src") and re.match(r"^\s*javascript:", v, re.I):
                    continue
                parts.append(f'{k}="{html.escape(v, quote=True)}"')
        if tag == "img":
            parts.append('loading="lazy"')
        if tag == "iframe":
            parts += ['loading="lazy"', 'allowfullscreen', 'frameborder="0"']
        if tag == "a" and (a.get("href") or "").startswith("http"):
            parts.append('rel="noopener"')
        self.out.append("<" + " ".join(parts) + ">")
        if tag == "iframe" and void:
            self.out.append("</iframe>")


def clean(fragment):
    c = Cleaner()
    c.feed(fragment)
    c.close()
    body = "".join(c.out)
    body = re.sub(r"<p>\s*</p>", "", body)
    body = re.sub(r"(<a [^>]*>)\s*(<img [^>]*>)\s*</a>", r"\2", body)  # unwrap image-only links
    return body.strip()


def substack_url():
    text = (ROOT / "_config.yml").read_text(encoding="utf-8")
    m = re.search(r'^substack_url:\s*"?([^"\s#]*)"?', text, re.M)
    return (m.group(1) if m else "").rstrip("/")


def text_of(item, tag):
    el = item.find(tag, NS)
    return (el.text or "").strip() if el is not None else ""


def main():
    base = substack_url()
    if not base:
        print("substack_url is empty in _config.yml; skipping.")
        return

    # The query string skips a stale CDN copy (seen right after a publication is created,
    # when /feed was still cached as a redirect to the profile page).
    req = urllib.request.Request(
        f"{base}/feed?t={int(datetime.now().timestamp())}",
        headers={"User-Agent": "personal-site-feed-sync/1.0", "Cache-Control": "no-cache"},
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        root = ET.fromstring(r.read())

    POSTS.mkdir(parents=True, exist_ok=True)
    seen = written = 0
    for item in root.iter("item"):
        link = text_of(item, "link")
        title = text_of(item, "title")
        body_html = text_of(item, "content:encoded")
        if not link or not title or not body_html:
            continue
        body = clean(body_html)
        if not re.sub(r"<[^>]+>", "", body).strip() and "<img" not in body:
            continue  # nothing to show (e.g. an empty test post)
        seen += 1
        when = parsedate_to_datetime(text_of(item, "pubDate")) if text_of(item, "pubDate") else datetime.now(timezone.utc)
        local = when.astimezone(TZ)
        slug = re.sub(r"[^a-z0-9-]+", "-", link.rstrip("/").split("/p/")[-1].lower()).strip("-") or "post"
        path = POSTS / f"{local:%Y-%m-%d}-{slug}.html"

        subtitle = html.unescape(text_of(item, "description"))
        fm = {
            "title": title.replace("|", "｜"),  # "|" is the field separator in the home page's update list
            "date": local.strftime("%Y-%m-%d %H:%M:%S %z"),
            "tags": [],
            "description": subtitle,
            "source": "substack",
            "original_url": link,
        }
        if re.search(r"[㐀-鿿]", title + subtitle):
            fm["lang"] = "zh-Hant"
        lines = ["---", "# Generated from Substack by .github/scripts/update_substack.py — edit the post on Substack instead."]
        for k, v in fm.items():
            lines.append(f"{k}: {v}" if k == "date" else f"{k}: {json.dumps(v, ensure_ascii=False)}")
        lines += ["---", "{% raw %}", body, "{% endraw %}", ""]
        content = "\n".join(lines)
        if not path.exists() or path.read_text(encoding="utf-8") != content:
            path.write_text(content, encoding="utf-8")
            written += 1

    print(f"posts_in_feed={seen} posts_written={written}")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # make the Action fail with a readable message
        print(f"::error::Substack sync failed: {e!r}")
        sys.exit(1)
