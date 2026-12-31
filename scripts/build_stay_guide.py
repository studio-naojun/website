"""Build static SEO directory and family stay guide for NaoJun Stay Atlas from stay/data/hotels.json (HUB 094).

Keeps all 133 Hilton / Marriott Japan hotels crawlable in static HTML while linking directly
into /stay/ pre-filtered views via atlas.js query parameters.
"""
from __future__ import annotations

import argparse
import html
import json
import sys
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[1]
DATA_PATH = ROOT / "stay" / "data" / "hotels.json"
OUT_PATH = ROOT / "stay" / "guide" / "index.html"

REGION_ORDER = ["北海道", "東北", "関東", "中部", "近畿", "中国", "九州・沖縄"]
REGION_SLUGS = {
    "北海道": "hokkaido",
    "東北": "tohoku",
    "関東": "kanto",
    "中部": "chubu",
    "近畿": "kinki",
    "中国": "chugoku",
    "九州・沖縄": "kyushu-okinawa",
}


def esc(value: object) -> str:
    return html.escape(str(value or ""), quote=True)


def short_text(obj: dict | None, fallback: str = "公式確認") -> str:
    if not isinstance(obj, dict):
        return fallback
    txt = str(obj.get("text") or "").strip()
    if txt:
        return txt
    avail = obj.get("available")
    if avail is True:
        return "あり"
    if avail is False:
        return "なし"
    return fallback


def facility_summary(hotel: dict) -> str:
    tags = []
    for key, label in (("pool", "プール"), ("onsen", "温泉"), ("lounge", "ラウンジ")):
        item = hotel.get(key) or {}
        if item.get("available") is True:
            tags.append(label)
    return "・".join(tags) if tags else "—"


def render_html(payload: dict) -> str:
    # Match stay/atlas.js: retired/hidden records are retained in the dataset, not active inventory.
    all_hotels: list[dict] = payload.get("hotels") or []
    hotels = [h for h in all_hotels if (h.get("status") or "open") in ("open", "planned")]
    generated_on = str(payload.get("generated_on") or "")
    open_count = sum(1 for h in hotels if (h.get("status") or "open") == "open")
    planned_count = sum(1 for h in hotels if h.get("status") == "planned")
    # Keep a dated rebranding notice separate from the active chain directory.
    exit_notices = []
    for h in all_hotels:
        if h.get("status") != "closed" or not isinstance(h.get("brand_exit"), dict):
            continue
        exit_info = h["brand_exit"]
        official = str(exit_info.get("successor_official_url") or "")
        link = f' <a href="{esc(official)}" rel="noopener noreferrer">新ホテルの公式サイト</a>' if official.startswith("https://") else ""
        exit_notices.append(f'<li>{esc(h.get("name_ja"))}：{esc(h.get("opening_note"))}{link}</li>')
    exit_html = '<h2>掲載終了のお知らせ</h2><ul>' + "".join(exit_notices) + "</ul>" if exit_notices else ""

    by_region: dict[str, list[dict]] = {r: [] for r in REGION_ORDER}
    for h in hotels:
        r = str(h.get("region") or "")
        by_region.setdefault(r, []).append(h)

    region_nav = []
    region_sections = []
    for region in REGION_ORDER:
        items = sorted(by_region.get(region, []), key=lambda x: (x.get("prefecture", ""), x.get("name_ja", "")))
        if not items:
            continue
        slug = REGION_SLUGS[region]
        region_nav.append(f'<li><a href="#region-{slug}">{esc(region)}（{len(items)}軒）</a></li>')
        rows = []
        for h in items:
            name_ja = str(h.get("name_ja") or "")
            name_en = str(h.get("name_en") or "")
            pref = str(h.get("prefecture") or "")
            city = str(h.get("city") or "")
            place = f"{pref} {city}".strip()
            chain = str(h.get("chain") or "")
            child = short_text(h.get("child"))
            breakfast = short_text(h.get("breakfast"))
            fac = facility_summary(h)
            status_note = f'（{esc(h.get("opening_note") or "開業予定")}）' if h.get("status") == "planned" else ""
            atlas_href = f"/stay/?q={quote(name_ja)}"
            official_url = str(h.get("official_url") or "")
            official_link = (
                f' / <a href="{esc(official_url)}" target="_blank" rel="noopener noreferrer">公式<span aria-hidden="true">↗</span><span class="ns-sr">（新しいタブ）</span></a>'
                if official_url.startswith("https://")
                else ""
            )
            name_cell = f'<a href="{atlas_href}">{esc(name_ja)}</a>{status_note}'
            if name_en:
                name_cell += f'<br><span class="ns-meta" lang="en">{esc(name_en)}</span>'
            rows.append(
                "<tr>"
                f"<td>{name_cell}</td>"
                f"<td>{esc(place)}<br><span class=\"ns-meta\">{esc(chain)}</span></td>"
                f"<td>{esc(child)}</td>"
                f"<td>{esc(breakfast)}</td>"
                f"<td>{esc(fac)}{official_link}</td>"
                "</tr>"
            )
        area_search = f"/stay/?area={quote(region)}"
        region_sections.append(
            f'<section class="ns-section" id="region-{slug}" aria-labelledby="heading-{slug}">\n'
            f'<div class="ns-shelf__head"><h2 class="ns-h2" id="heading-{slug}">{esc(region)}のヒルトン・マリオット（{len(items)}軒）</h2>'
            f'<p><a class="ns-link" href="{area_search}">{esc(region)}を地図と条件で絞り込む</a></p></div>\n'
            f'<table tabindex="0" aria-label="{esc(region)}のホテル一覧（横にスクロールできます）">\n'
            "<thead><tr><th>ホテル名</th><th>所在地・チェーン</th><th>添い寝条件</th><th>子ども朝食</th><th>プール・温泉・ラウンジ</th></tr></thead>\n"
            "<tbody>\n"
            + "\n".join(rows)
            + "\n</tbody></table>\n</section>"
        )

    quick_filters = [
        ("/stay/?age=12", "小学生（12歳）まで添い寝可"),
        ("/stay/?pool=1", "プールがある宿"),
        ("/stay/?onsen=1", "温泉・大浴場がある宿"),
        ("/stay/?lounge=1", "ラウンジがある宿"),
        ("/stay/?chain=Hilton%20Honors", "ヒルトン系のみ"),
        ("/stay/?chain=Marriott%20Bonvoy", "マリオット系のみ"),
    ]
    quick_html = "".join(f'<li><a href="{href}">{esc(label)}</a></li>' for href, label in quick_filters)

    return f"""<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="description" content="日本国内のヒルトン・マリオット系{len(hotels)}ホテルを地域別にまとめた子連れ宿泊ガイド。添い寝の年齢上限・子ども朝食・プール・温泉・ラウンジを一覧で比較し、条件検索へ進めます。">
  <meta name="theme-color" content="#ffffff">
  <title>ヒルトン・マリオット子連れホテル一覧と選び方（全{len(hotels)}軒） | NaoJun Stay Atlas</title>
  <link rel="stylesheet" href="/assets/css/ns.css?v=20261225c">
  <link rel="stylesheet" href="/assets/css/site.css?v=20261225c">
</head>
<body class="ns-page">
<a class="ns-skip" href="#main">本文へスキップ</a>
<header class="site-header"><div class="ns-wrap ns-header">
<a class="ns-logo" href="/" aria-label="NAOJUN STUDIOS ホーム"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M0 32H8A8 8 0 0 0 16 24V12A8 8 0 0 1 32 12V52A8 8 0 0 0 48 52V40A8 8 0 0 1 56 32H64"/></svg>NAOJUN STUDIOS</a>
<button class="menu-toggle ns-menu" type="button" aria-label="メニューを開く" aria-expanded="false" aria-controls="studio-nav">メニュー</button>
<nav class="ns-nav" id="studio-nav" aria-label="メインナビゲーション"><a href="/works/">作品</a><a href="/reports/">レポート</a><a href="/about/">スタジオについて</a><a href="/contact/">お問い合わせ</a><a href="https://naojun-studios.stores.jp/" target="_blank" rel="noopener noreferrer">ストア<span aria-hidden="true">↗</span><span class="ns-sr">（新しいタブ）</span></a></nav>
</div></header>
<main id="main">
<div class="ns-wrap ns-pagehead">
<nav class="ns-crumbs" aria-label="パンくず"><a href="/">ホーム</a><span aria-hidden="true">/</span><a href="/works/#tool">ツール</a><span aria-hidden="true">/</span><a href="/stay/">NaoJun Stay Atlas</a><span aria-hidden="true">/</span><span aria-current="page">全ホテル一覧とガイド</span></nav>
<h1 class="ns-h1 ns-h1--long">ヒルトン・マリオット子連れホテル一覧と選び方</h1>
<p class="ns-lede">日本国内のヒルトン・マリオット系{len(hotels)}ホテル（営業中{open_count}軒・開業予定{planned_count}軒）について、添い寝の年齢条件・子ども朝食・プール・温泉・ラウンジを地域別にまとめています。</p>
<div class="ns-actions"><a class="ns-btn" href="/stay/">地図と条件で絞り込む</a><a class="ns-btn ns-btn--line" href="#directory">地域別一覧を見る</a></div>
</div>

<div class="ns-wrap ns-section">
<article class="ns-prose">
<h2 id="how-to-choose">子連れでヒルトン・マリオットを選ぶときの4つの確認点</h2>
<ol>
<li><strong>添い寝の上限年齢と人数</strong>：同じブランドでも「未就学児（6歳未満）まで」「小学生（12歳以下）まで」「17歳まで」と宿ごとに異なります。ベッド1台につき子ども1名までの制限や、客室定員の上限もあわせて確認します。</li>
<li><strong>子ども朝食の無料対象</strong>：会員特典の無料朝食は大人2名のみ対象で、添い寝の子どもは年齢別料金がかかる宿と、小学生まで無料の宿に分かれます。</li>
<li><strong>プール・温泉の利用年齢と季節営業</strong>：屋内プールでも時間制・年齢制限（例：4歳以上、保護者の同伴必須）があり、屋外プールは夏季限定のホテルが多くあります。</li>
<li><strong>エグゼクティブラウンジの子ども同伴</strong>：カクテルタイム（夕方以降）のみ12歳未満の入室を制限する宿や、代替のティータイム案内がある宿があります。</li>
</ol>
<p class="ns-meta">データ基準日：{esc(generated_on)}。料金や宿泊条件は改定されるため、予約前に必ず各ホテルの公式サイトで最新条件をご確認ください。</p>

{exit_html}

<h2 id="quick-search">条件からすぐ探す</h2>
<ul aria-label="条件別の絞り込みリンク">{quick_html}</ul>

<h2 id="directory">地域別ホテル一覧（全{len(hotels)}軒）</h2>
<ul aria-label="地域目次">{"".join(region_nav)}</ul>
</article>

{chr(10).join(region_sections)}

<section class="ns-section">
<p><a class="ns-link" href="/stay/">NaoJun Stay Atlas（地図・条件検索）へ戻る</a></p>
</section>
</div>
<!-- studio:related:start -->
<!-- studio:related:end -->
</main>
<footer class="site-footer ns-footer"><div class="ns-line ns-line--studio" aria-hidden="true"><i></i></div><div class="ns-wrap">
<p class="ns-footer__tag">日々に、小さな発明を。</p>
<nav class="ns-footer__cols footer-links" aria-label="フッターナビゲーション">
<div><p>作品</p><a href="/works/#game">ゲーム</a><a href="/works/#app">アプリ</a><a href="/works/#tool">ツール</a></div>
<div><p>レポート</p><a href="/investment/">投資レポート</a><a href="/admissions/">中学受験レポート</a><a href="/ai-dev/">AI開発・セキュリティ日報</a><a href="/futurecast/">FUTURECAST</a></div>
<div><p>スタジオ</p><a href="/about/">スタジオについて</a><a href="/kanade/">K.A.N.A.D.E.</a><a href="/contact/">お問い合わせ</a><a href="/privacy/">プライバシー</a></div>
<div><p>公式</p><a href="https://naojun-studios.stores.jp/" target="_blank" rel="noopener noreferrer">ストア<span aria-hidden="true">↗</span><span class="ns-sr">（新しいタブ）</span></a><a href="https://www.youtube.com/@naojunjp" target="_blank" rel="noopener noreferrer">YouTube<span aria-hidden="true">↗</span><span class="ns-sr">（新しいタブ）</span></a><a href="https://bsky.app/profile/naojun.jp" target="_blank" rel="me noopener noreferrer">Bluesky<span aria-hidden="true">↗</span><span class="ns-sr">（新しいタブ）</span></a><a href="/feed.xml">RSS</a></div>
</nav>
<div class="ns-footer__end footer-inner"><span>© <span data-year>2026</span> NAOJUN STUDIOS</span><a href="#main">ページの先頭へ</a></div>
</div></footer>
  <script src="/assets/js/main.js?v=20261025a"></script>
  <script src="/assets/js/studio.js?v=20261225c" defer></script>
</body>
</html>
"""


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="fail if stay/guide/index.html is stale")
    args = parser.parse_args()

    payload = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    raw = render_html(payload)

    # Apply shared studio sync & discovery metadata so --check matches the committed output exactly.
    sys.path.insert(0, str(ROOT / "scripts"))
    import build_discovery  # noqa: E402
    import sync_studio  # noqa: E402

    synced = sync_studio.sync_page(ROOT, OUT_PATH, raw)
    final = build_discovery.with_discovery_metadata(synced, "https://naojun.jp/stay/guide/", None)
    final = sync_studio.sync_page(ROOT, OUT_PATH, final)

    if args.check:
        if not OUT_PATH.exists() or OUT_PATH.read_text(encoding="utf-8") != final:
            print("stay/guide/index.html is stale; run python3 scripts/build_stay_guide.py", file=sys.stderr)
            return 1
        print(f"PASS stay/guide/index.html ({len(payload.get('hotels', []))} stored records in sync)")
        return 0

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(final, encoding="utf-8", newline="\n")
    print(f"Generated {OUT_PATH.relative_to(ROOT).as_posix()} ({len(payload.get('hotels', []))} stored records)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
