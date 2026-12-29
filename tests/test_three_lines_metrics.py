"""Protect first-party traffic coverage on the standalone three-line tool.

The visitor's text must not be captured. These are static contract checks;
they do not claim a real visitor was observed.
"""
from hashlib import sha256
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
TOOL_HTML = ROOT / "tools" / "3lines" / "index.html"
GLOBAL_COLLECTOR = ROOT / "assets" / "js" / "main.js"
TOOL_APP = ROOT / "tools" / "3lines" / "src" / "main-v2.js"
LEGACY_APP = ROOT / "tools" / "3lines" / "src" / "main.js"
LEGACY_STYLE = ROOT / "tools" / "3lines" / "app.css"


class ThreeLinesMetricsContract(unittest.TestCase):
    def test_standalone_tool_loads_existing_collector_once(self):
        html = TOOL_HTML.read_text(encoding="utf-8")
        self.assertEqual(html.count('src="/assets/js/main.js?v=20261025a"'), 1)
        self.assertEqual(html.count('src="src/main-v2.js?v=20261229a"'), 1)

    def test_legacy_cached_html_assets_are_immutable(self):
        # Older HTML can outlive the asset cache. Retain the exact pre-redesign
        # file paths and bytes while new HTML uses different physical paths.
        self.assertEqual(sha256(LEGACY_APP.read_bytes()).hexdigest(),
                         "b37cdd35df151ad59da7586b5c49a1691225517b3af7acb4d33affa01a2a6880")
        self.assertEqual(sha256(LEGACY_STYLE.read_bytes()).hexdigest(),
                         "fcd9839aee6c21d85fe5d184cba0bdf22504203166058b5df674213867abe943")
        html = TOOL_HTML.read_text(encoding="utf-8")
        self.assertEqual(html.count('href="app-v2.css?v=20261229a"'), 1)
        self.assertNotIn('src="src/main.js', html)
        self.assertNotIn('href="app.css', html)

    def test_existing_collector_retains_privacy_exclusions(self):
        script = GLOBAL_COLLECTOR.read_text(encoding="utf-8")
        for guard in ("navigator.webdriver", "navigator.doNotTrack",
                      "navigator.globalPrivacyControl", "utm_source",
                      "naojun-analytics-off"):
            with self.subTest(guard=guard):
                self.assertIn(guard, script)
        self.assertIn("daily_visit", script)
        self.assertIn("https://naojun-metrics.pages.dev/e", script)

    def test_no_secondary_collector_in_tool_app(self):
        for path in (TOOL_APP, LEGACY_APP):
            with self.subTest(path=path.name):
                app = path.read_text(encoding="utf-8")
                self.assertNotIn("naojun-metrics.pages.dev", app)


if __name__ == "__main__":
    unittest.main()
