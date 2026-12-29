"""Atom discovery metadata must reflect first publication, not later correction."""
from __future__ import annotations

import sys
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import build_discovery as discovery

ATOM = "{http://www.w3.org/2005/Atom}"


def atom_datetime(value: str) -> str:
    # Consistent date-only serialization: a known JST calendar date is encoded
    # at its start, not interpreted as an observed publication instant.
    return value if "T" in value else value + "T00:00:00+09:00"


def entries(root):
    return root.findall(ATOM + "entry")


class DiscoveryAtomTests(unittest.TestCase):
    def test_feed_author_covers_entries(self):
        """RFC 4287 §4.1.1/§4.1.2 requires author metadata."""
        _, records, updated = discovery.load_article_entries()
        root = ET.fromstring(discovery.build_feed(records, updated))
        self.assertEqual(root.findtext(ATOM + "author/" + ATOM + "name"), "NAOJUN STUDIOS")

    def test_first_publication_stays_separate_from_correction(self):
        """Exact first-publication time and update time survive revisions."""
        row = {
            "url": "https://naojun.jp/ai-dev/daily/example/",
            "title": "初版 & 更新",
            "summary": "確認",
            "section": "ai-dev",
            "published_at": "2026-12-28",
            "first_published_at": "2026-12-28T13:00:00+09:00",
            "updated_at": "2026-12-28T13:00:00+09:00",
        }
        corrected = {**row, "updated_at": "2026-12-29T14:19:57.123+09:00"}
        first = entries(ET.fromstring(discovery.build_feed([row], row["updated_at"])))[0]
        later = entries(ET.fromstring(discovery.build_feed([corrected], corrected["updated_at"])))[0]
        for entry in (first, later):
            self.assertEqual(entry.findtext(ATOM + "id"), row["url"])
            self.assertEqual(entry.find(ATOM + "link").get("href"), row["url"])
            self.assertEqual(entry.findtext(ATOM + "published"), row["first_published_at"])
            self.assertEqual(entry.findtext(ATOM + "title"), row["title"])
        self.assertEqual(later.findtext(ATOM + "updated"), corrected["updated_at"])

    def test_date_only_first_publication_differs_from_issue_and_update(self):
        row = {
            "url": "https://naojun.jp/investment/monthly/example/",
            "title": "月次",
            "summary": "初版は日付のみ",
            "section": "investment",
            "published_at": "2026-10-31",
            "first_published_at": "2026-10-04",
            "updated_at": "2026-10-31T10:03:00+09:00",
        }
        entry = entries(ET.fromstring(discovery.build_feed([row], row["updated_at"])))[0]
        self.assertEqual(entry.findtext(ATOM + "published"), "2026-10-04T00:00:00+09:00")
        self.assertEqual(entry.findtext(ATOM + "updated"), row["updated_at"])
        legacy = {**row, "published_at": "2026-10-31", "updated_at": "2026-10-31"}
        del legacy["first_published_at"]
        entry = entries(ET.fromstring(discovery.build_feed([legacy], "2026-10-31T00:00:00+09:00")))[0]
        self.assertEqual(entry.findtext(ATOM + "published"), "2026-10-31T00:00:00+09:00")
        self.assertEqual(entry.findtext(ATOM + "updated"), "2026-10-31T00:00:00+09:00")

    def test_checked_in_atom_matches_source_order_identity_and_dates(self):
        """All current entries retain exact feed identity and truthful dates."""
        _, records, updated = discovery.load_article_entries()
        root = ET.parse(ROOT / "feed.xml").getroot()
        self.assertEqual(root.findtext(ATOM + "updated"), updated)
        self.assertEqual(root.findtext(ATOM + "author/" + ATOM + "name"), "NAOJUN STUDIOS")
        expected = records[:50]
        actual = entries(root)
        self.assertEqual([e.findtext(ATOM + "id") for e in actual], [r["url"] for r in expected])
        self.assertEqual(len({r["url"] for r in expected}), len(expected))
        for entry, row in zip(actual, expected):
            with self.subTest(url=row["url"]):
                self.assertEqual(entry.find(ATOM + "link").get("href"), row["url"])
                self.assertEqual(entry.findtext(ATOM + "published"), atom_datetime(row["first_published_at"]))
                self.assertEqual(entry.findtext(ATOM + "updated"), atom_datetime(row["updated_at"]))
                self.assertEqual(entry.findtext(ATOM + "title"), row["title"])
                self.assertEqual(entry.findtext(ATOM + "summary"), row["summary"])
                self.assertEqual(entry.find(ATOM + "category").get("term"), row["section"])


if __name__ == "__main__":
    unittest.main()
