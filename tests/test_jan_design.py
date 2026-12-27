"""JAN redesign contract: useful visible content, stable URLs and accessible controls."""
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
INDEX = (ROOT / 'tools/jan/index.html').read_text(encoding='utf-8')
GUIDE = (ROOT / 'tools/jan/guide/index.html').read_text(encoding='utf-8')
CSS = (ROOT / 'assets/css/jan-search-v2.css').read_text(encoding='utf-8')
JS = (ROOT / 'assets/js/jan-search.js').read_text(encoding='utf-8')


class JanDesignTests(unittest.TestCase):
    def test_intent_matches_visible_heading_and_canonical(self):
        self.assertIn('<title>JANコード検索・商品横断検索 | NAOJUN STUDIOS</title>', INDEX)
        self.assertRegex(INDEX, r'<h1[^>]*>JANコード検索・商品横断検索</h1>')
        self.assertIn('href="https://naojun.jp/tools/jan/"', INDEX)
        self.assertIn('JANコードの調べ方', GUIDE)
        self.assertIn('href="https://naojun.jp/tools/jan/guide/"', GUIDE)
        self.assertIn('ns-crumbs', INDEX)

    def test_search_and_examples_precede_results(self):
        self.assertLess(INDEX.index('type="submit"'), INDEX.index('id="scan-button"'))
        self.assertLess(INDEX.index('data-jan-example="1"'), INDEX.index('id="results-section"'))
        self.assertIn('検索キーワード', INDEX)
        self.assertIn('<noscript>', INDEX)

    def test_visible_retailer_scope_matches_real_store_names(self):
        stores = re.findall(r"name: '([^']+)'", JS)
        self.assertEqual(len(stores), 14)
        visible = re.search(r'<[^>]+id="jan-supported-stores"[^>]*>(.*?)</p>', INDEX, re.S)
        self.assertIsNotNone(visible)
        for store in stores:
            self.assertIn(store, visible.group(1))
        self.assertIn('価格や在庫を自動取得', INDEX)
        self.assertIn('/tools/jan/guide/', INDEX)
        self.assertIn('/tools/jan/compatible-parts/', INDEX)

    def test_revisioned_stylesheet_is_loaded_by_both_pages(self):
        # A new URL isolates the redesign from cached pre-redesign HTML/CSS.
        for doc in (INDEX, GUIDE):
            self.assertIn('/assets/css/jan-search-v2.css?', doc)
            self.assertNotIn('/assets/css/jan-search.css?', doc)
        self.assertTrue((ROOT / 'assets/css/jan-search.css').is_file())

    def test_brand_token_and_accessibility_contract(self):
        self.assertIn('var(--ns-accent)', CSS)
        self.assertNotRegex(CSS, r'var\(--(?:text|bg|surface|line|muted|accent)\)')
        self.assertIn('var(--ns-tap)', CSS)
        self.assertIn("setAttribute('aria-describedby', 'jan-store-help')", JS)
        self.assertIn("setAttribute('aria-invalid'", JS)
        self.assertIn("setAttribute('aria-labelledby'", JS)
        self.assertIn("scannerClose.focus()", JS)
        self.assertIn("prefers-reduced-motion: reduce", JS)
        self.assertIn('role="status"', INDEX)


if __name__ == '__main__':
    unittest.main()
