from __future__ import annotations

import argparse
import html
import json
import re
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SITE_URL = "https://naojun.jp"
INDEXNOW_KEY = "a9c83d5f77e64b1f8d2e4906cb71a354"
SAME_AS = [
    "https://www.youtube.com/@naojunjp",
    "https://bsky.app/profile/naojun.jp",
    "https://naojun-studios.stores.jp/",
]
MARKER_START = "<!-- naojun-discovery:start -->"
MARKER_END = "<!-- naojun-discovery:end -->"
MANUAL_MARKER = '<meta name="naojun-discovery" content="manual">'
EXCLUDED_PARTS = {
    ".git",
    ".github",
    ".futurecast-private-local",
    "_templates",
    "feedback-gas",
    "node_modules",
    "tests",
}


def extract(pattern: str, source: str) -> str:
    match = re.search(pattern, source, flags=re.IGNORECASE | re.DOTALL)
    if not match:
        return ""
    return html.unescape(re.sub(r"\s+", " ", match.group(1)).strip())


def page_url(path: Path) -> str:
    rel = path.relative_to(ROOT).parent.as_posix()
    return SITE_URL + ("/" if rel == "." else f"/{rel}/")


def load_article_entries() -> tuple[dict[str, dict[str, str]], list[dict[str, str]], str]:
    by_url: dict[str, dict[str, str]] = {}
    entries: list[dict[str, str]] = []
    updated_values: list[str] = []

    for section in ("admissions", "investment", "ai-dev"):
        feed_path = ROOT / section / "feed.json"
        if not feed_path.exists():
            continue
        payload = json.loads(feed_path.read_text(encoding="utf-8"))
        updated = str(payload.get("updated_at", ""))
        if updated and payload.get("entries"):
            updated_values.append(updated)
        for raw in payload.get("entries", []):
            if not isinstance(raw, dict):
                continue
            path = str(raw.get("path", "")).strip("/")
            if not path:
                continue
            item = {
                "section": section,
                "id": str(raw.get("id", "")),
                "type": str(raw.get("type", "article")),
                "published_at": str(raw.get("published_at", "")),
                "first_published_at": str(raw.get("first_published_at", raw.get("published_at", ""))),
                "updated_at": str(raw.get("updated_at", raw.get("published_at", ""))),
                "title": str(raw.get("title", "")),
                "summary": str(raw.get("summary", "")),
                "url": f"{SITE_URL}/{section}/{path}/",
            }
            by_url[item["url"]] = item
            entries.append(item)

    entries.sort(key=lambda item: (item["published_at"], item["url"]), reverse=True)
    updated_at = max(updated_values) if updated_values else ""
    return by_url, entries, updated_at


def iter_index_pages() -> list[Path]:
    pages: list[Path] = []
    for path in ROOT.rglob("index.html"):
        rel = path.relative_to(ROOT)
        if any(part in EXCLUDED_PARTS for part in rel.parts):
            continue
        source = path.read_text(encoding="utf-8")
        robots = extract(r'<meta\s+name=["\']robots["\'][^>]+content=["\']([^"\']+)["\']', source)
        if "noindex" in robots.lower():
            continue
        # A moved page only forwards visitors; its destination is listed instead.
        if re.search(r'<meta\s+http-equiv=["\']refresh["\']', source, flags=re.IGNORECASE):
            continue
        pages.append(path)
    return sorted(pages)


def discovery_block(url: str, title: str, description: str, article: dict[str, str] | None) -> str:
    page_type = "article" if article else "website"
    structured: dict[str, object]
    organization = {
        "@type": "Organization",
        "@id": f"{SITE_URL}/#organization",
        "name": "NAOJUN STUDIOS",
        "url": SITE_URL + "/",
        "sameAs": SAME_AS,
    }
    if article:
        structured = {
            "@context": "https://schema.org",
            "@type": "Article",
            "headline": article["title"] or title,
            "description": article["summary"] or description,
            "datePublished": article["first_published_at"] or article["published_at"],
            "mainEntityOfPage": url,
            "publisher": organization,
        }
        if article.get("updated_at") and article["updated_at"] != article["published_at"]:
            structured["dateModified"] = article["updated_at"]
    elif url == SITE_URL + "/":
        structured = {
            "@context": "https://schema.org",
            "@graph": [
                organization,
                {
                    "@type": "WebSite",
                    "@id": f"{SITE_URL}/#website",
                    "name": "NAOJUN STUDIOS",
                    "url": SITE_URL + "/",
                    "publisher": {"@id": f"{SITE_URL}/#organization"},
                    "inLanguage": "ja",
                },
            ],
        }
    else:
        structured = {
            "@context": "https://schema.org",
            "@type": "WebPage",
            "name": title,
            "description": description,
            "url": url,
            "isPartOf": {"@type": "WebSite", "name": "NAOJUN STUDIOS", "url": SITE_URL + "/"},
            "publisher": organization,
            "inLanguage": "ja",
        }

    json_ld = json.dumps(structured, ensure_ascii=False, separators=(",", ":"))
    esc_title = html.escape(title, quote=True)
    esc_description = html.escape(description, quote=True)
    esc_url = html.escape(url, quote=True)
    return "\n".join(
        [
            MARKER_START,
            f'  <link rel="canonical" href="{esc_url}">',
            '  <link rel="alternate" type="application/atom+xml" title="NAOJUN STUDIOS updates" href="https://naojun.jp/feed.xml">',
            f'  <meta property="og:type" content="{page_type}">',
            '  <meta property="og:site_name" content="NAOJUN STUDIOS">',
            f'  <meta property="og:title" content="{esc_title}">',
            f'  <meta property="og:description" content="{esc_description}">',
            f'  <meta property="og:url" content="{esc_url}">',
            '  <meta name="twitter:card" content="summary">',
            f'  <script type="application/ld+json">{json_ld}</script>',
            MARKER_END,
        ]
    )


def with_discovery_metadata(source: str, url: str, article: dict[str, str] | None) -> str:
    if MANUAL_MARKER in source:
        if MARKER_START in source and MARKER_END in source:
            source = re.sub(
                r"\s*" + re.escape(MARKER_START) + r".*?" + re.escape(MARKER_END),
                "",
                source,
                count=1,
                flags=re.DOTALL,
            )
        return source

    title = extract(r"<title>(.*?)</title>", source) or "NAOJUN STUDIOS"
    description = extract(
        r'<meta\s+name=["\']description["\'][^>]+content=["\']([^"\']*)["\']',
        source,
    )
    if article:
        title = article["title"] or title
        description = article["summary"] or description

    block = discovery_block(url, title, description, article)
    if MARKER_START in source and MARKER_END in source:
        source = re.sub(
            re.escape(MARKER_START) + r".*?" + re.escape(MARKER_END),
            block,
            source,
            count=1,
            flags=re.DOTALL,
        )
    else:
        source = source.replace("</head>", block + "\n</head>", 1)
    return source


def build_sitemap(pages: list[tuple[str, dict[str, str] | None]], site_updated_at: str) -> str:
    rows = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ]
    for url, article in pages:
        rows.append("  <url>")
        rows.append(f"    <loc>{html.escape(url)}</loc>")
        lastmod = article.get("updated_at", article.get("published_at", "")) if article else site_updated_at
        if lastmod:
            rows.append(f"    <lastmod>{html.escape(lastmod)}</lastmod>")
        rows.append("  </url>")
    rows.append("</urlset>")
    return "\n".join(rows) + "\n"


def render_section_links(section: str, entries: list[dict[str, str]]) -> str:
    items = [item for item in entries if item["section"] == section]
    if section == "investment":
        return "\n".join(
            f'<a class="article-entry" href="{html.escape(item["url"].removeprefix(SITE_URL + "/investment/"), quote=True)}">'
            f'<div class="article-kicker">{html.escape(item["type"].upper())} · {html.escape(item["published_at"])}</div>'
            f'<div><div class="article-title">{html.escape(item["title"])}</div><p class="article-summary">{html.escape(item["summary"])}</p></div>'
            '<div class="article-arrow" aria-hidden="true">→</div></a>'
            for item in items
        )
    if section == "admissions":
        return "\n".join(
            '<article class="admissions-report-card">'
            f'<div class="report-meta">{"SPECIAL" if item["type"] == "special" else "WEEKLY"} / {html.escape(item["published_at"])}</div>'
            f'<div><h3>{html.escape(item["title"])}</h3><p>{html.escape(item["summary"])}</p></div>'
            f'<a class="report-link" href="{html.escape(item["url"].removeprefix(SITE_URL + "/admissions/"), quote=True)}">読む</a>'
            '</article>'
            for item in items
        )
    if section == "ai-dev":
        return "\n".join(
            f'<a class="article-entry" href="{html.escape(item["url"].removeprefix(SITE_URL + "/ai-dev/"), quote=True)}">'
            f'<div><div class="article-kicker">DAILY · {html.escape(item["published_at"])}</div>'
            f'<div class="article-title">{html.escape(item["title"])}</div>'
            f'<p class="article-summary">{html.escape(item["summary"])}</p></div>'
            '<div class="article-arrow" aria-hidden="true">→</div></a>'
            for item in items
        )
    raise ValueError(f"Unsupported section: {section}")


def with_static_section_links(source: str, section: str, entries: list[dict[str, str]]) -> str:
    if section == "investment":
        pattern = r'(<div id="article-list" class="article-list">).*?(</div>\s*</div>\s*</section>)'
    elif section == "admissions":
        pattern = r'(<div id="admissions-report-list" class="admissions-report-list">).*?(</div>\s*</div>\s*</section>)'
    elif section == "ai-dev":
        pattern = r'(<div id="ai-dev-article-list" class="article-list">).*?(</div>\s*<p class="ai-dev-empty")'
    else:
        raise ValueError(f"Unsupported section: {section}")
    rendered = render_section_links(section, entries)
    replacement = lambda match: match.group(1) + "\n" + rendered + "\n        " + match.group(2)
    source, count = re.subn(pattern, replacement, source, count=1, flags=re.DOTALL)
    if count != 1:
        raise ValueError(f"Could not render static {section} article links")
    if section == "ai-dev":
        # The empty message remains accessible when the feed has no entries.
        source = re.sub(r'(<p class="ai-dev-empty")(?: hidden)?', r'\1 hidden' if rendered else r'\1', source, count=1)
    return source


def build_feed(entries: list[dict[str, str]], updated_at: str) -> str:
    if not updated_at and entries:
        updated_at = entries[0]["published_at"] + "T00:00:00+09:00"
    rows = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="ja">',
        "  <title>NAOJUN STUDIOS updates</title>",
        f"  <id>{SITE_URL}/feed.xml</id>",
        f'  <link rel="self" href="{SITE_URL}/feed.xml"/>',
        f'  <link rel="alternate" href="{SITE_URL}/"/>',
        '  <link rel="hub" href="https://pubsubhubbub.appspot.com/"/>',
        f"  <updated>{html.escape(updated_at)}</updated>",
    ]
    for item in entries[:50]:
        published = item["published_at"]
        raw_updated = item.get("updated_at", "")
        updated = raw_updated if "T" in raw_updated else (raw_updated or published) + "T00:00:00+09:00"
        rows.extend(
            [
                "  <entry>",
                f"    <title>{html.escape(item['title'])}</title>",
                f"    <id>{html.escape(item['url'])}</id>",
                f'    <link href="{html.escape(item["url"], quote=True)}"/>',
                f"    <updated>{html.escape(updated)}</updated>",
                f"    <published>{html.escape(updated)}</published>",
                f'    <category term="{html.escape(item["section"])}"/>',
                f"    <summary>{html.escape(item['summary'])}</summary>",
                "  </entry>",
            ]
        )
    rows.append("</feed>")
    return "\n".join(rows) + "\n"


def desired_files() -> dict[Path, str]:
    article_by_url, entries, updated_at = load_article_entries()
    site_config = json.loads((ROOT / "content" / "site.json").read_text(encoding="utf-8"))
    site_updated_at = str(site_config.get("updated_at", ""))
    outputs: dict[Path, str] = {}
    sitemap_pages: list[tuple[str, dict[str, str] | None]] = []

    for page in iter_index_pages():
        url = page_url(page)
        article = article_by_url.get(url)
        source = page.read_text(encoding="utf-8")
        rendered = with_discovery_metadata(source, url, article)
        if url == SITE_URL + "/investment/":
            rendered = with_static_section_links(rendered, "investment", entries)
        elif url == SITE_URL + "/admissions/":
            rendered = with_static_section_links(rendered, "admissions", entries)
        elif url == SITE_URL + "/ai-dev/":
            rendered = with_static_section_links(rendered, "ai-dev", entries)
        outputs[page] = rendered
        sitemap_pages.append((url, article))

    sitemap_pages.sort(key=lambda row: row[0])
    outputs[ROOT / "sitemap.xml"] = build_sitemap(sitemap_pages, site_updated_at)
    outputs[ROOT / "feed.xml"] = build_feed(entries, updated_at)
    outputs[ROOT / "robots.txt"] = (
        "User-agent: *\n"
        "Allow: /\n\n"
        f"Sitemap: {SITE_URL}/sitemap.xml\n"
    )
    outputs[ROOT / f"{INDEXNOW_KEY}.txt"] = INDEXNOW_KEY
    return outputs


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="fail if generated discovery files are stale")
    args = parser.parse_args()

    changed: list[str] = []
    for path, desired in desired_files().items():
        current = path.read_text(encoding="utf-8") if path.exists() else None
        if current == desired:
            continue
        changed.append(path.relative_to(ROOT).as_posix())
        if not args.check:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(desired, encoding="utf-8", newline="\n")

    if args.check and changed:
        print("Discovery artifacts are stale:", file=sys.stderr)
        for item in changed:
            print(f"  {item}", file=sys.stderr)
        return 1

    print(json.dumps({"changed": changed, "count": len(changed)}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
