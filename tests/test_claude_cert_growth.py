"""Regression checks for Claude Cert SEO, static domain syllabus, internal links, UTM conventions, and privacy."""
from __future__ import annotations

import html as html_mod
import json
import re
import unicodedata
import unittest
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parents[1]
CODES = ("ccao-f", "ccdv-f", "ccdv-p", "ccar-f", "ccar-p")
TOKEN_RE = re.compile(r"^[a-z0-9_-]+$")


class ClaudeCertGrowthTest(unittest.TestCase):
    def test_claude_cert_pages_have_seo_metadata_structured_data_domains_and_metrics(self):
        hub_html = (ROOT / "claude-cert/index.html").read_text(encoding="utf-8")
        self.assertIn("1,850問", hub_html)
        pages = [
            ("claude-cert/index.html", "https://naojun.jp/claude-cert/", None),
            *[
                (f"claude-cert/{code}/index.html", f"https://naojun.jp/claude-cert/{code}/", code)
                for code in CODES
            ],
        ]
        for rel, canonical, code in pages:
            page_html = (ROOT / rel).read_text(encoding="utf-8")
            self.assertIn(f'<link rel="canonical" href="{canonical}">', page_html, rel)
            self.assertIn('<meta name="description" content="', page_html, rel)
            self.assertIn("日本語", page_html, rel)
            self.assertIn("無料・登録不要", page_html, rel)
            self.assertIn('<meta property="og:image" content="https://naojun.jp/claude-cert/assets/og.png">', page_html, rel)
            self.assertIn('<meta name="twitter:card" content="summary_large_image">', page_html, rel)
            self.assertIn("/assets/js/main.js?v=20261025a", page_html, rel)
            self.assertIn("非公式", page_html, rel)
            self.assertIn("人の専門家の監修は受けていません", page_html, rel)

            match = re.search(r'<script type="application/ld\+json">(.*?)</script>', page_html, re.S)
            self.assertIsNotNone(match, f"{rel} missing JSON-LD")
            graph = json.loads(match.group(1)).get("@graph", [])
            by_type = {node.get("@type"): node for node in graph}
            self.assertIn("WebApplication", by_type, rel)
            self.assertIn("BreadcrumbList", by_type, rel)
            self.assertIn("FAQPage", by_type, rel)
            self.assertTrue(by_type["WebApplication"].get("about"), f"{rel} WebApplication missing about")

            if code:
                meta = json.loads((ROOT / f"claude-cert/data/{code}/meta.json").read_text(encoding="utf-8"))
                self.assertIn('href="/claude-cert/#coverage"', page_html, rel)
                for domain in meta["domains"]:
                    self.assertIn(html_mod.escape(domain["name_ja"], quote=True), page_html, f"{rel} missing domain {domain['name_ja']}")
                    self.assertIn(f'{domain["weight"]}%', page_html, f"{rel} missing weight {domain['weight']}%")
                for other in CODES:
                    if other != code:
                        self.assertIn(f'href="/claude-cert/{other}/"', page_html, f"{rel} missing link to {other}")

    def test_legacy_ccao_f_redirects_cleanly_without_duplication(self):
        stub = (ROOT / "ccao-f/index.html").read_text(encoding="utf-8")
        self.assertIn('<link rel="canonical" href="https://naojun.jp/claude-cert/ccao-f/">', stub)
        self.assertIn("url=/claude-cert/ccao-f/", stub)

        sitemap = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
        self.assertNotIn("https://naojun.jp/ccao-f/", sitemap)
        self.assertIn("https://naojun.jp/claude-cert/", sitemap)
        for code in CODES:
            self.assertIn(f"https://naojun.jp/claude-cert/{code}/", sitemap)

        for path in sorted(ROOT.rglob("index.html")):
            if any(part in {".git", "_templates", "tests"} for part in path.parts):
                continue
            page_html = path.read_text(encoding="utf-8")
            self.assertNotIn('href="/ccao-f/"', page_html, f"Stale /ccao-f/ link found in {path}")

    def test_claude_specific_internal_links_exist_with_1850_count(self):
        targets = (
            "tools/3lines/meeting-notes/index.html",
            "tools/3lines/school-notices/index.html",
            "tools/3lines/travel-booking/index.html",
        )
        for rel in targets:
            page_html = (ROOT / rel).read_text(encoding="utf-8")
            self.assertIn('href="/claude-cert/"', page_html, f"{rel} should link to /claude-cert/")
            self.assertIn("1,850問", page_html, f"{rel} should show updated 1,850問 count")

    def test_general_cert_entries_show_all_seven_and_keep_claude_specific_link(self):
        # The approved home and AI-dev entries now promote all certifications,
        # not only the Claude bank. Keep the Claude-specific total separate.
        claude_counts = {
            code: sum(len(json.loads(p.read_text(encoding="utf-8"))["questions"])
                      for p in (ROOT / "claude-cert/data" / code).glob("set*.json"))
            for code in CODES
        }
        other_counts = {
            code: sum(len(json.loads(p.read_text(encoding="utf-8"))["questions"])
                      for p in (ROOT / "cert/data" / code).glob("set*.json"))
            for code in ("ai-901", "genai-leader")
        }
        self.assertEqual(sum(claude_counts.values()), 1850)
        self.assertEqual(other_counts, {"ai-901": 250, "genai-leader": 275})
        self.assertEqual(sum(claude_counts.values()) + sum(other_counts.values()), 2375)
        for rel, counts in (
            ("claude-cert/index.html", ("5試験", "1,850問")),
            ("cert/index.html", ("7試験", "2,375問")),
        ):
            page_html = (ROOT / rel).read_text(encoding="utf-8")
            for count in counts:
                self.assertIn(count, page_html, rel)

        destinations = ("/cert/", "/cert/ai-901/", "/cert/genai-leader/", "/claude-cert/")
        for rel, marker in (("index.html", "pickup"), ("ai-dev/index.html", "cert-related")):
            page_html = (ROOT / rel).read_text(encoding="utf-8")
            start, end = f"<!-- studio:{marker}:start -->", f"<!-- studio:{marker}:end -->"
            self.assertEqual(page_html.count(start), 1, rel)
            self.assertEqual(page_html.count(end), 1, rel)
            entry = page_html.split(start, 1)[1].split(end, 1)[0]
            for word in ("7試験", "2,375問", "無料", "登録不要", "非公式"):
                self.assertIn(word, entry, rel)
            for href in destinations:
                self.assertEqual(entry.count(f'href="{href}"'), 1, f"{rel}: {href}")
                self.assertTrue((ROOT / href.strip("/") / "index.html").is_file(), href)
            self.assertRegex(entry, r'<a\b[^>]*href="/claude-cert/"[^>]*>Claude認定試験（5試験）</a>')

    def test_growth_doc_utms_match_main_js_token_rules_and_use_1850(self):
        doc = (ROOT / "docs/CLAUDE-CERT-GROWTH.md").read_text(encoding="utf-8")
        self.assertNotIn("s-7d4a9c2e", doc, "Do not expose private metrics URL in public repo docs")
        self.assertNotIn("1,250", doc, "Stale 1,250 count should not remain in growth doc")
        self.assertIn("1,850", doc)

        urls = re.findall(r"https://naojun\.jp/claude-cert/\?[^\s)`\"']+", doc)
        self.assertGreaterEqual(len(urls), 6, "Expected at least 6 UTM-tagged promo URLs")
        campaigns = set()
        for url in urls:
            qs = parse_qs(urlsplit(url).query)
            for key, max_len in (("utm_source", 32), ("utm_medium", 32), ("utm_campaign", 64)):
                self.assertIn(key, qs, f"Missing {key} in {url}")
                val = qs[key][0]
                self.assertRegex(val, TOKEN_RE, f"{key}={val} fails assets/js/main.js token rule")
                self.assertLessEqual(len(val), max_len, f"{key}={val} exceeds max length {max_len}")
            self.assertTrue(
                qs["utm_campaign"][0].startswith("claude_cert_"),
                f"Campaign should start with claude_cert_: {url}",
            )
            campaigns.add(qs["utm_campaign"][0])
        self.assertEqual(len(campaigns), 6, "Expected 6 distinct UTM campaigns for 2x(X/Bluesky/Blog)")

    def test_practice_share_and_analytics_do_not_transmit_scores_or_answers(self):
        practice_js = (ROOT / "claude-cert/assets/practice.js").read_text(encoding="utf-8")
        self.assertNotIn("naojun-metrics.pages.dev", practice_js)
        self.assertIn(
            'var url="https://naojun.jp/claude-cert/"+CODE+"/?utm_source=share&utm_medium=earned&utm_campaign=claude-cert-share-202612";',
            practice_js,
        )
        main_js = (ROOT / "assets/js/main.js").read_text(encoding="utf-8")
        for forbidden in ("score", "answer", "email", "name"):
            self.assertNotIn(f"payload.set('{forbidden}'", main_js)

    def test_social_drafts_fit_platform_limits_and_avoid_prohibited_claims(self):
        doc = (ROOT / "docs/CLAUDE-CERT-GROWTH.md").read_text(encoding="utf-8")
        blocks = re.findall(
            r"#### (X 案\d|Bluesky 案\d)[^\n]*\n.*?\`\`\`text\n(.*?)\n\`\`\`",
            doc,
            re.S,
        )
        self.assertEqual(len(blocks), 4, "Expected 2 X drafts and 2 Bluesky drafts")
        for label, body in blocks:
            self.assertIn("1,850問", body, f"{label} must mention 1,850問")
            for forbidden in ("合格保証", "公認", "公式問題", "実際の試験問題"):
                self.assertNotIn(forbidden, body, f"{label} must not contain {forbidden}")
            if label.startswith("X "):
                normalized = re.sub(r"https?://\S+", "X" * 23, body)
                weight = sum(2 if unicodedata.east_asian_width(c) in ("W", "F") else 1 for c in normalized)
                self.assertLessEqual(weight, 280, f"{label} exceeds X weight 280: {weight}")
            else:
                self.assertLessEqual(len(body), 300, f"{label} exceeds Bluesky 300 chars: {len(body)}")


if __name__ == "__main__":
    unittest.main()
