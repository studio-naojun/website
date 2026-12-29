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


APP_SCHEMAS: dict[str, dict[str, object]] = {
    "/stay/": {
        "@type": "WebApplication",
        "applicationCategory": "TravelApplication",
        "operatingSystem": "Web",
        "isAccessibleForFree": True,
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "JPY"},
    },
    "/tools/admission-planner-v2/": {
        "@type": "WebApplication",
        "applicationCategory": "EducationalApplication",
        "operatingSystem": "Web",
        "isAccessibleForFree": True,
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "JPY"},
    },
    "/tools/jan/": {
        "@type": "WebApplication",
        "applicationCategory": "ShoppingApplication",
        "operatingSystem": "Web",
        "isAccessibleForFree": True,
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "JPY"},
    },
    "/tools/3lines/": {
        "@type": "WebApplication",
        "applicationCategory": "UtilitiesApplication",
        "operatingSystem": "Web",
        "isAccessibleForFree": True,
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "JPY"},
    },
    "/works/ametsuta/": {
        "@type": "WebApplication",
        "applicationCategory": "GameApplication",
        "operatingSystem": "Web",
        "isAccessibleForFree": True,
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "JPY"},
    },
    "/works/ametsuta/play/": {
        "@type": "WebApplication",
        "applicationCategory": "GameApplication",
        "operatingSystem": "Web",
        "isAccessibleForFree": True,
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "JPY"},
    },
    "/works/flock-runner/": {
        "@type": "WebApplication",
        "applicationCategory": "GameApplication",
        "operatingSystem": "Web",
        "isAccessibleForFree": True,
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "JPY"},
    },
    "/works/flock-runner/play/": {
        "@type": "WebApplication",
        "applicationCategory": "GameApplication",
        "operatingSystem": "Web",
        "isAccessibleForFree": True,
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "JPY"},
    },
    "/ai-shiritori/": {
        "@type": "WebApplication",
        "applicationCategory": "GameApplication",
        "operatingSystem": "Web",
        "isAccessibleForFree": True,
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "JPY"},
    },
}

BREADCRUMB_SECTIONS: dict[str, tuple[str, str]] = {
    "works": ("作品", f"{SITE_URL}/works/"),
    "reports": ("レポート", f"{SITE_URL}/reports/"),
    "admissions": ("中学受験レポート", f"{SITE_URL}/admissions/"),
    "investment": ("投資レポート", f"{SITE_URL}/investment/"),
    "ai-dev": ("AI開発・セキュリティ日報", f"{SITE_URL}/ai-dev/"),
    "stay": ("NaoJun Stay Atlas", f"{SITE_URL}/stay/"),
    "koechara": ("Koechara", f"{SITE_URL}/koechara/"),
    "tools": ("作品", f"{SITE_URL}/works/#tool"),
}


def breadcrumb_list(url: str, title: str) -> dict[str, object] | None:
    path = url.removeprefix(SITE_URL)
    if path == "/":
        return None
    parts = [p for p in path.strip("/").split("/") if p]
    items: list[dict[str, object]] = [
        {"@type": "ListItem", "position": 1, "name": "ホーム", "item": SITE_URL + "/"}
    ]
    pos = 2
    if len(parts) >= 2 and parts[0] in ("admissions", "investment", "ai-dev"):
        items.append({"@type": "ListItem", "position": pos, "name": "レポート", "item": f"{SITE_URL}/reports/"})
        pos += 1
        sec_name, sec_url = BREADCRUMB_SECTIONS[parts[0]]
        items.append({"@type": "ListItem", "position": pos, "name": sec_name, "item": sec_url})
        pos += 1
    elif len(parts) >= 2 and parts[0] in BREADCRUMB_SECTIONS:
        sec_name, sec_url = BREADCRUMB_SECTIONS[parts[0]]
        items.append({"@type": "ListItem", "position": pos, "name": sec_name, "item": sec_url})
        pos += 1
        if parts[0] == "tools" and len(parts) >= 3:
            tool_labels = {"jan": "商品横断検索", "3lines": "究極の3行"}
            if parts[1] in tool_labels:
                items.append(
                    {
                        "@type": "ListItem",
                        "position": pos,
                        "name": tool_labels[parts[1]],
                        "item": f"{SITE_URL}/tools/{parts[1]}/",
                    }
                )
                pos += 1
    elif len(parts) == 1 and parts[0] in ("admissions", "investment", "ai-dev"):
        items.append({"@type": "ListItem", "position": pos, "name": "レポート", "item": f"{SITE_URL}/reports/"})
        pos += 1
    elif len(parts) == 1 and parts[0] in ("stay", "koechara", "ai-shiritori"):
        items.append({"@type": "ListItem", "position": pos, "name": "作品", "item": f"{SITE_URL}/works/"})
        pos += 1

    clean_title = title.split(" | ")[0].split("｜")[0].strip() or title
    items.append({"@type": "ListItem", "position": pos, "name": clean_title, "item": url})
    return {
        "@type": "BreadcrumbList",
        "itemListElement": items,
    }


OG_IMAGES: list[tuple[str, str, str]] = [
    ("/stay/", "/assets/og/stay.png", "NaoJun Stay Atlas｜ヒルトン・マリオットの子連れホテル検索"),
    ("/works/ametsuta/", "/assets/og/ametsuta.png", "アメツタ｜無料ブラウザゲーム｜NAOJUN STUDIOS"),
    ("/works/flock-runner/", "/assets/og/flock-runner.png", "FLOCK RUNNER ことりの渡り｜無料ブラウザゲーム｜NAOJUN STUDIOS"),
    ("/tools/", "/assets/og/tools.png", "NAOJUN STUDIOSの無料ブラウザツール"),
    ("/ai-shiritori/", "/assets/og/tools.png", "AIしりとり｜無料ブラウザゲーム｜NAOJUN STUDIOS"),
    ("/admissions/", "/assets/og/admissions.png", "K.A.N.A.D.E. 中学受験レポート｜NAOJUN STUDIOS"),
    ("/investment/", "/assets/og/investment.png", "投資レポート｜NaoJun Investment Observatory"),
    ("/ai-dev/", "/assets/og/ai-dev.png", "AI開発・セキュリティ日報｜NAOJUN STUDIOS"),
    ("/futurecast/", "/assets/og/futurecast.png", "FUTURECAST 未来予想台帳｜NAOJUN STUDIOS"),
]
DEFAULT_OG_IMAGE = ("/assets/og/studio.png", "NAOJUN STUDIOS｜日々に、小さな発明を。")


def og_image_for(path: str) -> tuple[str, str]:
    for prefix, img_path, alt in OG_IMAGES:
        if path.startswith(prefix):
            return SITE_URL + img_path, alt
    return SITE_URL + DEFAULT_OG_IMAGE[0], DEFAULT_OG_IMAGE[1]


def discovery_block(url: str, title: str, description: str, article: dict[str, str] | None, *, film_image: dict | None = None) -> str:
    page_type = "article" if article else "website"
    path = url.removeprefix(SITE_URL)
    og_image_url, og_image_alt = og_image_for(path)
    og_width, og_height = 1200, 630
    if film_image:
        og_image_url = SITE_URL + film_image['src']
        og_image_alt = film_image['alt']
        og_width, og_height = film_image['width'], film_image['height']
    structured: dict[str, object]
    organization = {
        "@type": "Organization",
        "@id": f"{SITE_URL}/#organization",
        "name": "NAOJUN STUDIOS",
        "url": SITE_URL + "/",
        "sameAs": SAME_AS,
    }
    crumbs = breadcrumb_list(url, title)
    if article:
        node: dict[str, object] = {
            "@type": "Article",
            "headline": article["title"] or title,
            "description": article["summary"] or description,
            "image": og_image_url,
            "datePublished": article["first_published_at"] or article["published_at"],
            "mainEntityOfPage": url,
            "publisher": organization,
            "inLanguage": "ja",
        }
        if article.get("updated_at") and article["updated_at"] != article["published_at"]:
            node["dateModified"] = article["updated_at"]
        structured = {"@context": "https://schema.org", "@graph": [node, crumbs]} if crumbs else {"@context": "https://schema.org", **node}
    elif url == SITE_URL + "/":
        structured = {
            "@context": "https://schema.org",
            "@graph": [
                organization,
                {
                    "@type": "WebSite",
                    "@id": f"{SITE_URL}/#website",
                    "name": "NAOJUN STUDIOS",
                    "alternateName": "naojun.jp",
                    "description": description,
                    "url": SITE_URL + "/",
                    "publisher": {"@id": f"{SITE_URL}/#organization"},
                    "inLanguage": "ja",
                },
            ],
        }
    else:
        app_spec = APP_SCHEMAS.get(path)
        if app_spec:
            main_node: dict[str, object] = {
                **app_spec,
                "name": title,
                "description": description,
                "url": url,
                "publisher": organization,
                "inLanguage": "ja",
            }
        else:
            main_node = {
                "@type": "WebPage",
                "name": title,
                "description": description,
                "url": url,
                "isPartOf": {"@type": "WebSite", "name": "NAOJUN STUDIOS", "url": SITE_URL + "/"},
                "publisher": organization,
                "inLanguage": "ja",
            }
        structured = (
            {"@context": "https://schema.org", "@graph": [main_node, crumbs]}
            if crumbs
            else {"@context": "https://schema.org", **main_node}
        )

    json_ld = json.dumps(structured, ensure_ascii=False, separators=(",", ":"))
    esc_title = html.escape(title, quote=True)
    esc_description = html.escape(description, quote=True)
    esc_url = html.escape(url, quote=True)
    esc_og_img = html.escape(og_image_url, quote=True)
    esc_og_alt = html.escape(og_image_alt, quote=True)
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
            f'  <meta property="og:image" content="{esc_og_img}">',
            f'  <meta property="og:image:width" content="{og_width}">',
            f'  <meta property="og:image:height" content="{og_height}">',
            f'  <meta property="og:image:alt" content="{esc_og_alt}">',
            '  <meta name="twitter:card" content="summary_large_image">',
            f'  <script type="application/ld+json">{json_ld}</script>',
            MARKER_END,
        ]
    )


def with_discovery_metadata(source: str, url: str, article: dict[str, str] | None, *, film_image: dict | None = None) -> str:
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

    block = discovery_block(url, title, description, article, film_image=film_image)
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
        if article:
            lastmod = article.get("updated_at", article.get("published_at", ""))
        elif url == SITE_URL + "/":
            lastmod = site_updated_at
        else:
            lastmod = ""
        if lastmod:
            rows.append(f"    <lastmod>{html.escape(lastmod)}</lastmod>")
        rows.append("  </url>")
    rows.append("</urlset>")
    return "\n".join(rows) + "\n"


def build_feed(entries: list[dict[str, str]], updated_at: str) -> str:
    if not updated_at and entries:
        updated_at = entries[0]["published_at"] + "T00:00:00+09:00"
    rows = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="ja">',
        "  <title>NAOJUN STUDIOS updates</title>",
        # RFC 4287 author metadata at feed level covers entries without an author.
        "  <author><name>NAOJUN STUDIOS</name></author>",
        f"  <id>{SITE_URL}/feed.xml</id>",
        f'  <link rel="self" href="{SITE_URL}/feed.xml"/>',
        f'  <link rel="alternate" href="{SITE_URL}/"/>',
        '  <link rel="hub" href="https://pubsubhubbub.appspot.com/"/>',
        f"  <updated>{html.escape(updated_at)}</updated>",
    ]
    for item in entries[:50]:
        published = item["published_at"]
        raw_published = item.get("first_published_at") or published
        # Keep the original publication distinct from issue date and correction.
        # Date-only source values use the existing JST day-start encoding; this
        # does not assert that publication was observed at midnight.
        first_published = raw_published if "T" in raw_published else raw_published + "T00:00:00+09:00"
        raw_updated = item.get("updated_at", "")
        updated = raw_updated if "T" in raw_updated else (raw_updated or published) + "T00:00:00+09:00"
        rows.extend(
            [
                "  <entry>",
                f"    <title>{html.escape(item['title'])}</title>",
                f"    <id>{html.escape(item['url'])}</id>",
                f'    <link href="{html.escape(item["url"], quote=True)}"/>',
                f"    <updated>{html.escape(updated)}</updated>",
                f"    <published>{html.escape(first_published)}</published>",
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
    works = json.loads((ROOT / "content" / "works.json").read_text(encoding="utf-8"))
    film_images = {SITE_URL + item["href"]: item["specimen"] for item in works
                   if item.get("category") == "film" and item.get("ambient_videos") and all(v.get("visibility") == "public" for v in item["ambient_videos"]) and item.get("specimen")}
    outputs: dict[Path, str] = {}
    sitemap_pages: list[tuple[str, dict[str, str] | None]] = []

    for page in iter_index_pages():
        url = page_url(page)
        article = article_by_url.get(url)
        source = page.read_text(encoding="utf-8")
        rendered = with_discovery_metadata(source, url, article, film_image=film_images.get(url))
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
