"""Regression checks for HUB-092 navigation normalization and technical SEO."""
from __future__ import annotations

import json
import re
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class TechSeo092Test(unittest.TestCase):
    def test_home_and_works_link_directly_to_claude_cert(self):
        for rel in ("index.html", "works/index.html"):
            html = (ROOT / rel).read_text(encoding="utf-8")
            self.assertIn('href="/claude-cert/"', html, f"{rel} must link directly to /claude-cert/")
            self.assertNotIn('href="/ccao-f/"', html, f"{rel} must not link to /ccao-f/ redirect stub")

    def test_sample_product_and_redirect_stub_excluded_from_sitemap(self):
        sitemap = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
        self.assertNotIn("/works/sample-product/", sitemap)
        self.assertNotIn("https://naojun.jp/ccao-f/", sitemap)
        self.assertIn("https://naojun.jp/claude-cert/", sitemap)
        sample = (ROOT / "works/sample-product/index.html").read_text(encoding="utf-8")
        self.assertIn("noindex", sample)
        self.assertNotIn("naojun-discovery:start", sample)

    def test_web_application_and_breadcrumb_structured_data(self):
        for rel, expected_type in (
            ("stay/index.html", "WebApplication"),
            ("tools/jan/index.html", "WebApplication"),
            ("tools/3lines/index.html", "WebApplication"),
            ("works/ametsuta/index.html", "WebApplication"),
            ("ai-shiritori/index.html", "WebApplication"),
        ):
            html = (ROOT / rel).read_text(encoding="utf-8")
            match = re.search(r'<script type="application/ld\+json">(.*?)</script>', html, re.S)
            self.assertIsNotNone(match, f"{rel} missing JSON-LD")
            data = json.loads(match.group(1))
            graph = data.get("@graph", [data])
            types = {node.get("@type") for node in graph}
            self.assertIn(expected_type, types, f"{rel} expected {expected_type}, got {types}")
            self.assertIn("BreadcrumbList", types, f"{rel} expected BreadcrumbList, got {types}")

    def test_sitemap_omits_fake_bulk_lastmod_on_static_pages(self):
        tree = ET.fromstring((ROOT / "sitemap.xml").read_text(encoding="utf-8"))
        ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
        by_loc = {}
        for node in tree.findall("s:url", ns):
            loc = node.findtext("s:loc", default="", namespaces=ns)
            lastmod = node.findtext("s:lastmod", default="", namespaces=ns)
            by_loc[loc] = lastmod
        self.assertTrue(by_loc.get("https://naojun.jp/"), "Homepage should keep lastmod")
        self.assertEqual(by_loc.get("https://naojun.jp/about/"), "", "Static page should omit bulk lastmod")
        self.assertTrue(
            any(lm for loc, lm in by_loc.items() if "/admissions/weekly/" in loc),
            "Article URLs should keep feed lastmod",
        )


if __name__ == "__main__":
    unittest.main()
