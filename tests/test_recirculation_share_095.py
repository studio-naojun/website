"""Regression checks for HUB-095 recirculation blocks, UTM share buttons, and no unapproved social queue additions."""
from __future__ import annotations

import json
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class RecirculationShare095Test(unittest.TestCase):
    def test_high_traffic_pages_include_populated_related_works(self):
        targets = [
            "tools/jan/index.html",
            "tools/jan/guide/index.html",
            "tools/jan/compatible-parts/index.html",
            "tools/3lines/guide/index.html",
            "stay/guide/index.html",
        ]
        for rel in targets:
            html = (ROOT / rel).read_text(encoding="utf-8")
            self.assertIn("<!-- studio:related:start -->", html, f"{rel} missing related block")
            self.assertIn("ほかの作品", html, f"{rel} related block was not synced")
            self.assertIn('href="/works/#tool"', html, f"{rel} missing shelf link")

    def test_stay_and_claude_cert_share_controls_and_js_syntax(self):
        stay_html = (ROOT / "stay/index.html").read_text(encoding="utf-8")
        stay_js = (ROOT / "stay/atlas.js").read_text(encoding="utf-8")
        self.assertIn('id="shareFilter"', stay_html)
        self.assertIn("utm_source=share&utm_medium=earned&utm_campaign=stay-atlas-share-202612", stay_js)

        cert_html = (ROOT / "claude-cert/ccao-f/index.html").read_text(encoding="utf-8")
        cert_js = (ROOT / "claude-cert/assets/practice.js").read_text(encoding="utf-8")
        self.assertIn('id="btnShareResult"', cert_html)
        self.assertIn("utm_source=share&utm_medium=earned&utm_campaign=claude-cert-share-202612", cert_js)

        for js_rel in ("stay/atlas.js", "claude-cert/assets/practice.js"):
            res = subprocess.run(["node", "--check", str(ROOT / js_rel)], capture_output=True, text=True)
            self.assertEqual(res.returncode, 0, res.stderr)

    def test_social_queue_excludes_unapproved_flagship_items(self):
        data = json.loads((ROOT / "content/social.json").read_text(encoding="utf-8"))
        ids = {item["id"] for item in data["items"]}
        for expected in (
            "claude-cert-hub-20261225",
            "stay-atlas-guide-20261225",
            "ametsuta-renewal-20261225",
        ):
            self.assertNotIn(expected, ids)


if __name__ == "__main__":
    unittest.main()
