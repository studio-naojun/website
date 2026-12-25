"""Shared NAOJUN STUDIOS chrome for the Python-built FUTURECAST pages.

Header, footer, asset version and stylesheet order come straight from scripts/sync_studio.py, so the
generated pages already match the synchronizer (its --check stays a no-op). The publication subnav
mirrors the one emitted by tools/futurecast/fc.mjs.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import sync_studio  # noqa: E402

NAV = [
    ("/futurecast/", "トップ"),
    ("/futurecast/high-conviction/", "HISTORY 50+"),
    ("/futurecast/data-disagrees/", "DATA DISAGREES"),
    ("/futurecast/era-shifts/", "低確率研究"),
    ("/futurecast/scoreboard/", "成績"),
    ("/futurecast/methodology/", "方法論"),
    ("/futurecast/archive/", "アーカイブ"),
]
CSP = "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'"


def version():
    return sync_studio.VERSION


def styles():
    sheets = [f"/assets/css/{name}.css" for name in sync_studio.SHARED_CSS] + ["/futurecast/assets/css/futurecast.css"]
    return "\n".join(f'  <link rel="stylesheet" href="{sheet}?v={version()}">' for sheet in sheets)


def header(current):
    markup, _ = sync_studio.chrome(ROOT, current)
    current_attr = ' aria-current="page"'
    links = "".join(f'<a href="{href}"{current_attr if href == current else ""}>{label}</a>' for href, label in NAV)
    return ('<a class="ns-skip" href="#main">本文へスキップ</a>\n' + markup + "\n"
            + '<div class="ns-wrap mast"><nav class="ns-crumbs" aria-label="パンくず"><a href="/">ホーム</a><span aria-hidden="true">/</span><a href="/reports/">レポート</a><span aria-hidden="true">/</span><a href="/futurecast/">FUTURECAST 未来予想台帳</a></nav>'
            + f'<nav class="mast-nav" aria-label="FUTURECAST">{links}</nav></div>')


def footer(script=True):
    """script=False keeps a page entirely JavaScript-free (ERA SHIFTS guarantees no <script>).
    Such pages carry the body class "ns-static", which tells the synchronizer never to add one."""
    _, markup = sync_studio.chrome(ROOT)
    return markup + (f'\n<script src="/assets/js/studio.js?v={version()}" defer></script>' if script else "")
