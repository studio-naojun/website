"""Regression checks for HUB-094 static SEO guides (Stay Atlas directory & Claude Cert structured data)."""
from __future__ import annotations

import json
import re
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class StaticGuides094Test(unittest.TestCase):
    def test_stay_guide_is_in_sync_with_hotels_json(self):
        res = subprocess.run(
            [sys.executable, str(ROOT / "scripts/build_stay_guide.py"), "--check"],
            capture_output=True,
            text=True,
        )
        self.assertEqual(res.returncode, 0, res.stderr or res.stdout)

    def test_stay_guide_contains_all_open_hotels_and_sitemap_entry(self):
        hotels = json.loads((ROOT / "stay/data/hotels.json").read_text(encoding="utf-8"))["hotels"]
        guide = (ROOT / "stay/guide/index.html").read_text(encoding="utf-8")
        import html as html_mod
        for h in hotels:
            if h.get("status") == "open":
                self.assertIn(html_mod.escape(h["name_ja"], quote=True), guide, f"Missing hotel in static guide: {h['name_ja']}")
        self.assertIn('href="/stay/"', guide)
        self.assertIn("/assets/js/main.js", guide)
        self.assertIn("/assets/og/stay.png", guide)
        sitemap = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
        self.assertIn("https://naojun.jp/stay/guide/", sitemap)
        stay_index = (ROOT / "stay/index.html").read_text(encoding="utf-8")
        self.assertIn('href="/stay/guide/"', stay_index)

    def test_claude_cert_has_web_application_breadcrumb_and_faq_jsonld(self):
        hub = (ROOT / "claude-cert/index.html").read_text(encoding="utf-8")
        match = re.search(r'<script type="application/ld\+json">(.*?)</script>', hub, re.S)
        self.assertIsNotNone(match)
        graph = json.loads(match.group(1)).get("@graph", [])
        types = {node.get("@type") for node in graph}
        self.assertIn("WebApplication", types)
        self.assertIn("BreadcrumbList", types)
        self.assertIn("FAQPage", types)


if __name__ == "__main__":
    unittest.main()
