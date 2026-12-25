"""Regression checks for HUB-093 site-wide OGP images and summary_large_image cards."""
from __future__ import annotations

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EXCLUDED_PARTS = {
    ".git",
    ".github",
    ".futurecast-private-local",
    "_partials",
    "_templates",
    "feedback-gas",
    "node_modules",
    "tests",
}


class Ogp093Test(unittest.TestCase):
    def test_all_indexable_pages_have_valid_og_image_and_large_card(self):
        missing_img = []
        missing_card = []
        missing_files = []

        for path in sorted(ROOT.rglob("index.html")):
            rel = path.relative_to(ROOT)
            if any(part in EXCLUDED_PARTS for part in rel.parts):
                continue
            html = path.read_text(encoding="utf-8")
            if re.search(r'<meta\s+http-equiv=["\']refresh["\']', html, re.I):
                continue
            if re.search(r'<meta\s+name=["\']robots["\'][^>]*noindex', html, re.I):
                continue

            og = re.search(
                r'<meta\s+property=["\']og:image["\'][^>]+content=["\']([^"\']+)["\']',
                html,
                re.I,
            )
            if not og:
                missing_img.append(rel.as_posix())
            else:
                url = og.group(1)
                self.assertTrue(url.startswith("https://naojun.jp/"), f"{rel}: {url}")
                local = ROOT / url.removeprefix("https://naojun.jp/")
                if not local.is_file():
                    missing_files.append((rel.as_posix(), url))

            if not re.search(
                r'<meta\s+name=["\']twitter:card["\'][^>]+content=["\']summary_large_image["\']',
                html,
                re.I,
            ):
                missing_card.append(rel.as_posix())

        self.assertEqual(missing_img, [], f"Missing og:image: {missing_img}")
        self.assertEqual(missing_card, [], f"Missing summary_large_image: {missing_card}")
        self.assertEqual(missing_files, [], f"Referenced og:image files missing: {missing_files}")


if __name__ == "__main__":
    unittest.main()
