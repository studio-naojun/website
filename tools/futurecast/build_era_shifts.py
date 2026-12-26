#!/usr/bin/env python3
"""Deterministic static renderer for Astra's unscored scenario atlas.

Run: python tools/futurecast/build_era_shifts.py
Check: python tools/futurecast/build_era_shifts.py --check
Only the editorial /era-shifts page is generated. This does not create or alter
forecast NDJSON, forecast scores, receipts, or the original three forecasts.
"""
import html
import json
import re
import sys
import uuid
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
import studio_chrome as chrome  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "futurecast/era-shifts/scenarios.json"
OUTPUT = ROOT / "futurecast/era-shifts/index.html"


def esc(value):
    return html.escape(str(value), quote=True)


def check_url(value):
    if not isinstance(value, str):
        return False
    parsed = urlparse(value)
    return parsed.scheme == "https" and bool(parsed.hostname) and not parsed.username and not parsed.password and len(value) <= 800


def validate(data):
    assert data["schema_version"] == 1 and data["status"] == "candidate_unscored"
    assert data["model"] == "Codex gpt-6-astra / medium"
    assert data["calibration"] == "uncalibrated subjective estimates"
    assert data["as_of"] == "2026-11-03"
    assert len(data["scenarios"]) == 8
    assert data["publication_note"] and data["disclaimer"]
    ids = set()
    positives = 0
    for scenario in data["scenarios"]:
        sid = scenario["id"]
        assert re.fullmatch(r"[a-z][a-z0-9-]{3,45}", sid) and sid not in ids, sid
        ids.add(sid)
        for field in ("title", "short", "domain", "consequence", "yes", "reason", "counter", "attribution", "resolution"):
            assert isinstance(scenario[field], str) and 0 < len(scenario[field]) < 1800, (sid, field)
        assert scenario["window"] == "2027年11月3日 23:59 JST"
        assert scenario["kind"] in ("disruption", "breakthrough")
        positives += scenario["kind"] == "breakthrough"
        if scenario["probability"] is None:
            assert scenario["probabilityLabel"] == "1%未満"
        else:
            p = scenario["probability"]
            assert isinstance(p, int) and 1 <= p <= 99 and scenario["probabilityLabel"] == str(p) + "%"
        assert 1 <= len(scenario["sources"]) <= 3
        for source in scenario["sources"]:
            assert source["label"] and check_url(source["url"]), (sid, source)
    assert positives >= 2
    return data


def sources(s):
    return "".join(f'<li><a href="{esc(x["url"])}" rel="noopener noreferrer">{esc(x["label"])}</a></li>' for x in s["sources"])


def kind(s):
    return "可能性の突破" if s["kind"] == "breakthrough" else "制度・システムの転換"


def card(s):
    return f"""<li class="ns-row"><h3 class="ns-row__name ns-h3"><a href="#{esc(s['id'])}" class="era-card {esc(s['kind'])}">{esc(s['title'])}</a></h3>
<p class="ns-row__desc">{esc(s['short'])}</p><p class="ns-row__meta ns-meta"><strong class="fc-num">{esc(s['probabilityLabel'])}</strong><br>{esc(s['domain'])}</p></li>"""


def detail(s):
    return f"""<article class="era-detail" id="{esc(s['id'])}" aria-labelledby="{esc(s['id'])}-title">
<header class="ns-split"><div><h3 class="ns-h2" id="{esc(s['id'])}-title">{esc(s['title'])}</h3><p class="ns-meta">{esc(s['domain'])}　{kind(s)}</p></div>
<div><p class="fc-prob"><strong>{esc(s['probabilityLabel'])}</strong><span>主観的発生確率・未校正</span></p><p>{esc(s['consequence'])}</p>
<dl class="ns-facts">
<div><dt>YESと判定する条件</dt><dd>{esc(s['yes'])}</dd></div>
<div><dt>期限</dt><dd>{esc(s['window'])}</dd></div>
<div><dt>なぜ起こり得るか</dt><dd>{esc(s['reason'])}</dd></div>
<div><dt>最大の反証</dt><dd>{esc(s['counter'])}</dd></div>
<div><dt>原因・解釈上の留保</dt><dd>{esc(s['attribution'])}</dd></div>
<div><dt>結果の判定主体</dt><dd>{esc(s['resolution'])}</dd></div>
<div><dt>背景資料と参照先</dt><dd><ul>{sources(s)}</ul><p class="ns-meta">出典は研究・リスクの背景を示すもので、{esc(s['probabilityLabel'])}という数値自体の統計的証明ではありません。</p></dd></div>
</dl></div></header></article>"""


def render(data):
    items = data["scenarios"]
    cards = "\n".join(card(s) for s in items)
    details = "\n".join(detail(s) for s in items)
    return f"""<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="{chrome.CSP}">
<meta name="theme-color" content="#ffffff">
<meta name="naojun-discovery" content="manual"><meta name="description" content="銀行網の停止から核融合の正味送電まで。歴史を変え得る8つの出来事を、主観的確率と判定基準・反証付きで検討する。">
<link rel="canonical" href="https://naojun.jp/futurecast/era-shifts/">
<meta property="og:title" content="ERA SHIFTS｜まさかが歴史になる。NAOJUN FUTURECAST">
<meta property="og:description" content="歴史的転換の8つの可能性。期限と判定条件を明示した未校正の予測候補。">
<meta property="og:url" content="https://naojun.jp/futurecast/era-shifts/">
<meta property="og:image" content="https://naojun.jp/assets/og/futurecast.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="FUTURECAST 未来予想台帳｜NAOJUN STUDIOS">
<meta name="twitter:card" content="summary_large_image">
{chrome.styles()}
<title>ERA SHIFTS｜歴史を変える8つの「まさか」｜NAOJUN STUDIOS</title></head><body class="ns-page fc-site ns-static">
{chrome.header("/futurecast/era-shifts/")}
<main id="main">
<div class="ns-wrap ns-pagehead">
<h1>「まさか」が、歴史になる。</h1>
<p class="ns-lede">2027年11月までに、人類の常識を揺さぶる出来事は起きるのか。衝撃の大きさと発生確率を混同せず、8つの問いを明文化する。</p>
<p class="ns-meta">ERA SHIFTS　未校正の候補予測 8件　2026-11-03〜2027-11-03</p>
<div class="ns-actions"><a class="ns-btn" href="#scenario-list">8つの分岐を見る</a><a class="ns-btn ns-btn--line" href="#method">確率の読み方</a></div>
</div>
<aside class="ns-wrap ns-section" aria-label="旧研究の取り扱い"><div class="ns-note"><h2 class="ns-h3">低確率シナリオの記録。</h2><p>こちらは旧企画として公開した8件の文明規模シナリオ研究です。発生確率は未校正の主観推定で、現在の「発生50%超かつ人々の予想と逆転」という主力企画には採択していません。過去の数値・判定条件は記録として維持しています。</p><p><a class="ns-link" href="/futurecast/data-disagrees/">新しいDATA DISAGREESの調査候補を見る</a></p></div></aside>
<section class="ns-wrap ns-section ns-split" id="method" aria-labelledby="method-title">
<h2 class="ns-h2" id="method-title">予言ではなく、未来を検証するための問い。</h2>
<div><p>これらは、まだ採点台帳に採択されていない予測候補です。確率はCodex Astraが示した主観的な判断であり、検証済みの統計値ではありません。背景資料から、その出来事の発生確率を直接計算したものでもありません。</p>
<p>社会を変える出来事でも、起こらない可能性は高い。だからこそ成立条件と反証・期限を先に明確にします。{esc(data['publication_note'])}</p></div></section>
<section class="ns-wrap ns-section" id="scenario-list" aria-labelledby="index-title"><div class="ns-shelf__head"><h2 class="ns-h2" id="index-title">未来の分岐点。</h2><p>確率は「衝撃の大きさ」ではありません。8件は互いに排他的ではなく、合計100%にはなりません。判定期限はすべて2027-11-03です。</p></div>
<ul class="ns-rows">
{cards}
</ul></section>
<section class="ns-wrap ns-section" aria-labelledby="details-title"><div class="ns-shelf__head"><h2 class="ns-h2" id="details-title">条件がなければ、予測ではない。</h2><p>各候補には判定条件・期限・反証を付けています。公式台帳に採択するときは初回確率を固定し、その後の変更は追記型の履歴で公開します。</p></div>
{details}</section>
<section class="ns-wrap ns-section ns-split" aria-labelledby="operation-title"><div><h2 class="ns-h2" id="operation-title">毎日ではなく、変化したときに。</h2><p class="ns-meta">速報の量ではなく、重要な前提が変わったかを追う。</p></div>
<div><dl class="ns-facts"><div><dt>月に1度</dt><dd>現在の主力候補の一次資料について、URLと応答の更新状況を確認します。</dd></div><div><dt>重要な新証拠が出たとき</dt><dd>数値推定と同一設問の世論が揃うかを検証して、初めて主力へ採択します。</dd></div><div><dt>四半期に1度</dt><dd>シナリオ候補を棚卸しし、採択済みの公開予測を消去・改ざんしません。</dd></div></dl>
<p class="ns-meta">このページは旧ERA SHIFTSの記録です。新しい更新基準は<a href="/futurecast/data-disagrees/">DATA DISAGREES</a>を確認してください。</p></div></section>
<section class="ns-wrap ns-section" aria-labelledby="legacy-title"><div class="ns-shelf__head"><h2 class="ns-h2" id="legacy-title">以前の予測も、消さない。</h2><p>既に公開済みの3件は結果待ちです。確率・判定条件・初回公開時刻を変更せず、従来の予測台帳で継続して追跡します。</p></div>
<ul class="ns-rows"><li class="ns-row"><h3 class="ns-row__name ns-h3"><a class="ns-row__link" href="/futurecast/p/fc-2026-0001/">Artemis IIIの有人Orion打ち上げ</a></h3></li>
<li class="ns-row"><h3 class="ns-row__name ns-h3"><a class="ns-row__link" href="/futurecast/p/fc-2026-0002/">ESAのPLATO衛星打ち上げ</a></h3></li>
<li class="ns-row"><h3 class="ns-row__name ns-h3"><a class="ns-row__link" href="/futurecast/p/fc-2026-0003/">米FOMCの政策金利予測</a></h3></li></ul>
<p class="ns-shelf__more"><a class="ns-link" href="/futurecast/">既存の予測台帳へ</a></p></section>
</main>

{chrome.footer(script=False)}

</body></html>
"""


def main():
    data = validate(json.loads(DATA.read_text(encoding="utf-8")))
    result = render(data)
    if sys.argv[1:] == ["--check"]:
        assert OUTPUT.exists() and OUTPUT.read_text(encoding="utf-8") == result, "ERA SHIFTS static HTML needs regeneration"
        print("ERA SHIFTS: checked static page, 8 unscored candidate events")
    elif len(sys.argv) == 1:
        temp = OUTPUT.with_name(OUTPUT.name + "." + uuid.uuid4().hex + ".tmp")
        try:
            temp.write_text(result, encoding="utf-8")
            temp.replace(OUTPUT)
        finally:
            temp.unlink(missing_ok=True)
        print("ERA SHIFTS: generated 8 unscored editorial candidate events; original three untouched")
    else:
        raise SystemExit("Usage: python tools/futurecast/build_era_shifts.py [--check]")


if __name__ == "__main__":
    main()
