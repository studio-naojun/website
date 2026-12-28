from __future__ import annotations

from datetime import date
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import smoke  # noqa: E402


def item(day: str, first: str | None = None) -> dict[str, object]:
    return {
        "id": f"daily-{day}",
        "published_at": day,
        "first_published_at": first or day,
    }


class ReleaseGuardTest(unittest.TestCase):
    def test_contiguous_newest_first_is_allowed(self) -> None:
        smoke.validate_daily_sequence(
            [item("2026-11-04"), item("2026-11-03", "2026-11-04"), item("2026-11-02", "2026-11-04")]
        )

    def test_missing_day_is_rejected(self) -> None:
        with self.assertRaisesRegex(AssertionError, "missing daily cycle"):
            smoke.validate_daily_sequence([item("2026-11-04"), item("2026-11-02")])

    def test_duplicate_day_is_rejected(self) -> None:
        with self.assertRaisesRegex(AssertionError, "duplicate daily cycle"):
            smoke.validate_daily_sequence([item("2026-11-04"), item("2026-11-04")])

    def test_backdated_first_publication_is_rejected(self) -> None:
        with self.assertRaisesRegex(AssertionError, "predates issue date"):
            smoke.validate_daily_sequence([item("2026-11-04", "2026-11-03")])

    def _missed(self, items: object) -> set[date]:
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "missed.json"
            path.write_text(json.dumps({"schema_version": 1, "missed": items}), encoding="utf-8")
            return smoke.load_missed_dates(path)

    def test_recorded_miss_does_not_block_later_issues(self) -> None:
        entries = [item("2026-12-31"), item("2026-12-29")]
        with self.assertRaisesRegex(AssertionError, "missing daily cycle"):
            smoke.validate_daily_sequence(entries)
        missed = self._missed([{"date": "2026-12-30", "recorded_at": "2026-12-31T07:05:00+09:00", "reason": "x"}])
        smoke.validate_daily_sequence(entries, hiatus_dates=missed)

    def test_only_the_recorded_day_is_excused(self) -> None:
        missed = self._missed([{"date": "2026-12-30", "recorded_at": "2026-12-31", "reason": "x"}])
        with self.assertRaisesRegex(AssertionError, "2026-12-29"):
            smoke.validate_daily_sequence([item("2026-12-31"), item("2026-12-28")], hiatus_dates=missed)

    def test_malformed_missed_records_fail_closed(self) -> None:
        good = {"date": "2026-12-30", "recorded_at": "2026-12-31", "reason": "x"}
        for bad in ({}, [{**good, "reason": ""}], [{**good, "date": "bad"}], [good, good],
                    [{**good, "recorded_at": "2026-12-30"}], [{**good, "recorded_at": None}]):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                self._missed(bad)

    def test_repository_missed_file_is_valid(self) -> None:
        smoke.load_missed_dates(smoke.MISSED_FILE)

    def test_repository_hiatus_file_covers_approved_periods(self) -> None:
        hiatus = smoke.load_hiatus_dates(smoke.HIATUS_FILE)
        self.assertNotIn(date(2026, 11, 19), hiatus)
        self.assertIn(date(2026, 11, 20), hiatus)
        self.assertIn(date(2026, 12, 16), hiatus)
        self.assertIn(date(2026, 12, 17), hiatus)
        self.assertIn(date(2026, 12, 27), hiatus)
        self.assertNotIn(date(2026, 12, 28), hiatus)

    def test_approved_hiatus_gap_is_allowed(self) -> None:
        hiatus = smoke.load_hiatus_dates(smoke.HIATUS_FILE)
        smoke.validate_daily_sequence(
            [item("2026-12-28"), item("2026-11-19"), item("2026-11-18")],
            hiatus_dates=hiatus,
        )

    def test_early_resumption_during_hiatus_is_allowed(self) -> None:
        hiatus = smoke.load_hiatus_dates(smoke.HIATUS_FILE)
        smoke.validate_daily_sequence(
            [item("2026-12-24"), item("2026-12-23"), item("2026-11-19")],
            hiatus_dates=hiatus,
        )

    def test_unexcused_day_after_hiatus_is_rejected(self) -> None:
        hiatus = smoke.load_hiatus_dates(smoke.HIATUS_FILE)
        with self.assertRaisesRegex(AssertionError, "2026-12-28"):
            smoke.validate_daily_sequence(
                [item("2026-12-29"), item("2026-11-19")],
                hiatus_dates=hiatus,
            )

    def test_partial_hiatus_still_rejects_unexcused_gap(self) -> None:
        excused = {date(2026, 11, 20)}
        with self.assertRaisesRegex(AssertionError, "2026-11-21"):
            smoke.validate_daily_sequence(
                [item("2026-11-22"), item("2026-11-19")],
                hiatus_dates=excused,
            )

    def test_malformed_or_unbounded_hiatus_fails_loudly(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "hiatus.json"
            # Missing decided_by / reason
            path.write_text(
                json.dumps({"schema_version": 1, "hiatus": [{"dates": ["2026-12-01"]}]}),
                encoding="utf-8",
            )
            with self.assertRaises(ValueError):
                smoke.load_hiatus_dates(path)

            # Unbounded range (> 62 days)
            path.write_text(
                json.dumps(
                    {
                        "schema_version": 1,
                        "hiatus": [
                            {
                                "from": "2026-01-01",
                                "to": "2026-12-31",
                                "decided_by": "Jun",
                                "reason": "too long",
                            }
                        ],
                    }
                ),
                encoding="utf-8",
            )
            with self.assertRaises(ValueError):
                smoke.load_hiatus_dates(path)

            # Reversed range
            path.write_text(
                json.dumps(
                    {
                        "schema_version": 1,
                        "hiatus": [
                            {
                                "from": "2026-12-10",
                                "to": "2026-12-01",
                                "decided_by": "Jun",
                                "reason": "reversed",
                            }
                        ],
                    }
                ),
                encoding="utf-8",
            )
            with self.assertRaises(ValueError):
                smoke.load_hiatus_dates(path)

            # Missing file returns empty set
            self.assertEqual(smoke.load_hiatus_dates(Path(tmp) / "missing.json"), set())


class SourceHrefTests(unittest.TestCase):
    def test_actual_malformed_link_is_rejected(self):
        for href in ("https://`","https:///host.org","https://localhost/x","https://user@host.org/x","https://bad..org/x","https://host.org/a b","http://host.org","javascript:alert(1)","//host.org/a"):
            with self.subTest(href=href):
                with self.assertRaises(AssertionError):smoke.validate_href(href)
    def test_legacy_exception_is_exact_unchanged_paragraph_and_single_issue(self):
        article=(smoke.ROOT/smoke.LEGACY_HREF_ISSUE).read_text()
        self.assertTrue(smoke.exact_legacy_href(smoke.LEGACY_HREF_ISSUE,article,smoke.LEGACY_HREF))
        self.assertFalse(smoke.exact_legacy_href("ai-dev/daily/2026-12-28/index.html",article,smoke.LEGACY_HREF))
        self.assertFalse(smoke.exact_legacy_href(smoke.LEGACY_HREF_ISSUE,article+smoke.LEGACY_HREF,smoke.LEGACY_HREF))
        self.assertFalse(smoke.exact_legacy_href(smoke.LEGACY_HREF_ISSUE,article.replace("11月2日公式告知","変更"),smoke.LEGACY_HREF))
        with self.assertRaises(AssertionError):smoke.validate_href(smoke.LEGACY_HREF)

    def test_good_https_query_and_fragment_and_internal_nav(self):
        for href in ("https://www.cve.org/CVERecord?id=CVE-2026-14284#detail","https://github.com/vendor/project/files?q=a%20b","/ai-dev/","#section","daily/2026-12-28/"):
            smoke.validate_href(href)


if __name__ == "__main__":
    unittest.main()
