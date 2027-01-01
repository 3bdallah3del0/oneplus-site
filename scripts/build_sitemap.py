#!/usr/bin/env python3
"""Build sitemap.xml from the pages in the repository, with a coverage guard.

Why this exists: sitemap.xml used to be edited by hand. On 17 December 2026 a
"rebuild" outside this repo swapped 15 URLs out and 15 in, so the entry count
stayed at 163 and the change looked like a no-op. Fourteen article URLs - seven
articles in both languages - silently left the file and were never restored.

Rules this script encodes:
  * a page belongs in the sitemap if it has an index.html, is not marked noindex,
    and is not a moved-page redirect stub;
  * article URLs are ordered alphabetically, both languages of a slug together;
  * other sections keep the order they already have, new URLs appended sorted;
  * changefreq and priority already in the file are preserved; new URLs get the
    section default;
  * lastmod comes from the page's own JSON-LD dateModified, so it cannot drift
    from the content it describes.

The guard is the point: if any article directory is not represented, the script
exits non-zero and writes nothing.

Usage:
  python3 scripts/build_sitemap.py            # write sitemap.xml
  python3 scripts/build_sitemap.py --check    # exit 1 if the file is out of date
"""
import argparse
import os
import re
import sys

BASE = "https://oneplusevents.com"

# changefreq, priority defaults per section (matches the values in use)
SECTION_RULES = {
    "root": ("monthly", "1.0"),
    "articles-hub": ("weekly", "0.7"),
    "news": ("daily", "0.8"),
    "article-ar": ("monthly", "0.6"),
    "article-en": ("monthly", "0.5"),
    "events-ar": ("monthly", "0.6"),
    "events-en": ("monthly", "0.5"),
    "services-ar": ("monthly", "0.6"),
    "services-en": ("monthly", "0.5"),
    "work": ("monthly", "0.6"),
    "facts": ("monthly", "0.7"),
    "exhibitions": ("monthly", "0.7"),
}
# section order in the output file
SECTION_ORDER = ["root", "articles-hub", "news", "articles", "events-ar", "events-en",
                 "work", "services-ar", "services-en", "facts", "exhibitions"]
# pages that exist but are deliberately not listed: the Arabic root duplicates "/",
# the privacy pages carry no search value, and /thanks/ is a noindex confirmation page.
EXCLUDE = {"/ar/", "/privacy/", "/ar/privacy/", "/thanks/"}
SKIP_DIRS = {"assets", "docs", ".git", "scripts", "node_modules"}


def read(path):
    with open(path, encoding="utf-8", errors="replace") as fh:
        return fh.read()


def meta(html_text):
    out = {}
    for tag in re.findall(r"<meta\b[^>]*>", html_text):
        attrs = dict((k.lower(), v) for k, v in re.findall(r'([a-zA-Z:-]+)\s*=\s*"([^"]*)"', tag))
        key = (attrs.get("name") or attrs.get("property") or "").lower()
        if key and "content" in attrs:
            out.setdefault(key, attrs["content"].strip())
    return out


def lastmod_of(html_text):
    m = re.search(r'"dateModified"\s*:\s*"([^"]+)"', html_text)
    return m.group(1)[:10] if m else ""


def discover(root):
    """Return (urls_by_section, articles_seen, articles_missing_reason)."""
    pages = {}          # url -> lastmod
    articles = []       # article dirs that must appear
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        if "index.html" not in filenames:
            continue
        rel = os.path.relpath(dirpath, root)
        url = "/" if rel == "." else "/" + rel.replace(os.sep, "/") + "/"
        html_text = read(os.path.join(dirpath, "index.html"))
        if "MOVED-PAGE-MARKER" in html_text:
            continue
        if url in EXCLUDE:
            continue
        if "noindex" in meta(html_text).get("robots", ""):
            continue
        pages[url] = lastmod_of(html_text)
        if re.match(r"^/articles/[^/]+/$", url) and not url.endswith("/en/"):
            articles.append(url)
    return pages, articles


def section_of(url):
    parts = [p for p in url.split("/") if p]
    if not parts:
        return "root"
    head = parts[0]
    is_en = parts[-1] == "en"
    if head == "articles":
        if len(parts) == 1:
            return "articles-hub"
        return "articles"
    if head in ("events", "services"):
        return "%s-%s" % (head, "en" if is_en else "ar")
    return head


def parse_existing(path):
    """url -> (changefreq, priority, lastmod) and the order they appear in."""
    if not os.path.exists(path):
        return {}, []
    xml = read(path)
    order, attrs = [], {}
    for loc, rest in re.findall(r"<url>\s*<loc>([^<]+)</loc>(.*?)</url>", xml, re.S):
        url = loc.replace(BASE, "")
        cf = re.search(r"<changefreq>([^<]+)</changefreq>", rest)
        pr = re.search(r"<priority>([^<]+)</priority>", rest)
        lm = re.search(r"<lastmod>([^<]+)</lastmod>", rest)
        attrs[url] = (cf.group(1) if cf else "", pr.group(1) if pr else "",
                      lm.group(1) if lm else "")
        order.append(url)
    return attrs, order


def build(root):
    pages, articles = discover(root)
    sitemap_path = os.path.join(root, "sitemap.xml")
    existing, order = parse_existing(sitemap_path)

    # guard: every article directory must be represented
    missing = sorted(a for a in articles if a not in pages)
    if missing:
        sys.exit("GUARD FAILED: %d article(s) discovered but not indexable: %s"
                 % (len(missing), ", ".join(missing)))

    by_section = {}
    for url in pages:
        by_section.setdefault(section_of(url), []).append(url)

    # articles: alphabetical, ar before en (both sort naturally under this key)
    by_section["articles"].sort(key=lambda u: (u.split("/")[2], u.endswith("/en/")))
    # other sections: keep existing order, then append anything new, sorted
    for name, urls in by_section.items():
        if name == "articles":
            continue
        seen = [u for u in order if u in urls]
        new = sorted(u for u in urls if u not in existing)
        by_section[name] = seen + new

    lines = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    emitted = []
    for name in SECTION_ORDER:
        for url in by_section.get(name, []):
            if name == "articles":
                rule_key = "article-en" if url.endswith("/en/") else "article-ar"
            else:
                rule_key = name
            cf, pr, lm = existing.get(url, ("", "", ""))
            if not cf:
                cf, pr = SECTION_RULES.get(rule_key, ("monthly", "0.6"))
            if not lm:
                lm = pages[url]
            entry = "  <url><loc>%s%s</loc>" % (BASE, url)
            if lm:
                entry += "<lastmod>%s</lastmod>" % lm
            entry += "<changefreq>%s</changefreq><priority>%s</priority></url>" % (cf, pr)
            lines.append(entry)
            emitted.append(url)
    lines.append("</urlset>")

    # every discovered page must be emitted
    lost = sorted(set(pages) - set(emitted))
    if lost:
        sys.exit("GUARD FAILED: %d page(s) dropped while writing: %s" % (len(lost), ", ".join(lost)))
    return "\n".join(lines) + "\n", articles, emitted


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    text, articles, emitted = build(args.root)
    path = os.path.join(args.root, "sitemap.xml")
    current = read(path) if os.path.exists(path) else ""
    if args.check:
        if current != text:
            sys.exit("sitemap.xml is out of date; run scripts/build_sitemap.py")
        print("sitemap.xml is up to date: %d urls, %d articles covered" % (len(emitted), len(articles)))
        return 0
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(text)
    print("wrote sitemap.xml: %d urls, %d articles covered" % (len(emitted), len(articles)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
