"""Focused, offline, fail-closed checks for AI Developer Watch public artifacts."""
from __future__ import annotations

from datetime import date, timedelta
from html.parser import HTMLParser
import json
import hashlib
from pathlib import Path
import re
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
AREA = ROOT / "ai-dev"
HIATUS_FILE = AREA / "hiatus.json"
MAX_HIATUS_SPAN_DAYS = 62
MISSED_FILE = AREA / "missed.json"


class Links(HTMLParser):
    def __init__(self, source: str):
        super().__init__()
        self.links: list[dict[str, str | None]] = []
        self.feed(source)

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag == "a":
            self.links.append(dict(attrs))


def validate_href(url: str) -> None:
    """Reject malformed/unsafe rendered hrefs, not merely non-HTTPS schemes."""
    assert not re.search(r"[\s\x00-\x1f\x7f`<>\\]", url), url
    try:
        parsed = urlsplit(url)
        port = parsed.port
    except ValueError as exc:
        raise AssertionError("Malformed link") from exc
    if not parsed.scheme:
        assert not parsed.netloc and not url.startswith("//"), url
        return
    assert parsed.scheme == "https" and parsed.hostname and parsed.username is None and parsed.password is None, url
    assert port in (None, 443), url
    try:
        host = parsed.hostname.encode("idna").decode("ascii").lower()
    except UnicodeError as exc:
        raise AssertionError("Malformed hostname") from exc
    labels = host.split(".")
    assert len(labels) >= 2 and len(host) <= 253 and re.search(r"[a-z]", labels[-1]), url
    assert all(re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", x) for x in labels), url
    assert not host.endswith((".local", ".localhost", ".internal", ".test", ".invalid")), url


# The only pre-existing malformed source link as of the 2026-12-28
# correction. This is not a general bypass: exact issue, exact href, exactly
# one occurrence, and exact unchanged paragraph. It is visible in smoke output
# and must not silently allow a new or altered bad link.
LEGACY_HREF_ISSUE = "ai-dev/daily/2026-11-16/index.html"
LEGACY_HREF = "https://github.blog/changelog/2026-11-02-<code>pull_request_target</code>-blocked-by-default-december-2/"
LEGACY_HREF_PARAGRAPH_SHA256 = "781108181b988f59ed12e484c06990b60c37f3f2d4d1bc0aaf87ba5dd3247e03"


def exact_legacy_href(article_path: str, article: str, url: str) -> bool:
    if article_path != LEGACY_HREF_ISSUE or url != LEGACY_HREF or article.count(url) != 1:
        return False
    lines = [line for line in article.splitlines() if url in line]
    return len(lines) == 1 and hashlib.sha256(lines[0].encode()).hexdigest() == LEGACY_HREF_PARAGRAPH_SHA256


def load_hiatus_dates(path: Path = HIATUS_FILE) -> set[date]:
    """Load approved AI Developer Watch hiatus dates (fail closed on malformed data)."""
    if not path.exists():
        return set()
    payload = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(payload, dict) or payload.get("schema_version") != 1:
        raise ValueError("hiatus file must be a JSON object with schema_version=1")
    entries = payload.get("hiatus")
    if not isinstance(entries, list):
        raise ValueError("hiatus field must be a list")

    excused: set[date] = set()
    for item in entries:
        if not isinstance(item, dict):
            raise ValueError("hiatus entry must be a JSON object")
        series = item.get("series")
        if series is not None and series != "ai_dev":
            continue
        if not str(item.get("decided_by") or "").strip() or not str(item.get("reason") or "").strip():
            raise ValueError("hiatus entry requires non-empty decided_by and reason")
        has_dates = False
        if "dates" in item:
            raw_dates = item["dates"]
            if not isinstance(raw_dates, list) or not raw_dates:
                raise ValueError("hiatus dates must be a non-empty list")
            for raw in raw_dates:
                excused.add(date.fromisoformat(str(raw)))
            has_dates = True
        if "from" in item or "to" in item:
            if "from" not in item or "to" not in item:
                raise ValueError("hiatus range requires both from and to")
            start = date.fromisoformat(str(item["from"]))
            end = date.fromisoformat(str(item["to"]))
            if end < start or (end - start).days > MAX_HIATUS_SPAN_DAYS:
                raise ValueError(
                    f"hiatus range must be ordered and at most {MAX_HIATUS_SPAN_DAYS} days"
                )
            cursor = start
            while cursor <= end:
                excused.add(cursor)
                cursor += timedelta(days=1)
            has_dates = True
        if not has_dates:
            raise ValueError("hiatus entry must define dates or from/to")
    return excused


def load_missed_dates(path: Path = MISSED_FILE) -> set[date]:
    """Load days that were due but not published (欠号), recorded by the publisher.

    A recorded miss is public and explicit, so later issues are not blocked by it.
    Malformed records fail closed; an unrecorded gap is still rejected.
    """
    if not path.exists():
        return set()
    payload = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(payload, dict) or payload.get("schema_version") != 1:
        raise ValueError("missed file must be a JSON object with schema_version=1")
    items = payload.get("missed")
    if not isinstance(items, list):
        raise ValueError("missed field must be a list")
    result: set[date] = set()
    for item in items:
        if not isinstance(item, dict) or not str(item.get("reason") or "").strip():
            raise ValueError("missed entry requires a reason")
        day = date.fromisoformat(str(item.get("date")))
        if date.fromisoformat(str(item.get("recorded_at"))[:10]) <= day:
            raise ValueError("missed entry must be recorded after the missed day")
        if day in result:
            raise ValueError(f"duplicate missed entry: {day.isoformat()}")
        result.add(day)
    return result


def validate_daily_sequence(
    entries: list[dict[str, object]],
    *,
    hiatus_dates: set[date] | None = None,
) -> None:
    excused = hiatus_dates or set()
    days = [date.fromisoformat(str(entry["published_at"])) for entry in entries]
    assert days == sorted(days, reverse=True), "ai-dev feed must be newest first"
    for newer, older in zip(days, days[1:]):
        assert newer > older, f"duplicate daily cycle date: {newer.isoformat()}"
        if newer - older != timedelta(days=1):
            missing: list[str] = []
            cursor = older + timedelta(days=1)
            while cursor < newer:
                if cursor not in excused:
                    missing.append(cursor.isoformat())
                cursor += timedelta(days=1)
            assert not missing, (
                f"missing daily cycle between {older.isoformat()} and {newer.isoformat()}"
                f" (unexcused: {', '.join(missing)})"
            )
    for entry, issue_day in zip(entries, days):
        first_published = date.fromisoformat(str(entry["first_published_at"]))
        assert first_published >= issue_day, (
            f"{entry['id']} first_published_at predates issue date"
        )


def validate() -> None:
    feed = json.loads((AREA / "feed.json").read_text(encoding="utf-8"))
    entries = feed["entries"]
    assert isinstance(entries, list)
    excused = load_hiatus_dates(HIATUS_FILE) | load_missed_dates(MISSED_FILE)
    validate_daily_sequence(entries, hiatus_dates=excused)
    assert (AREA / "index.html").is_file()
    assert (AREA / "PUBLISHER.md").is_file()
    assert "href=\"/ai-dev/\"" in (ROOT / "index.html").read_text(encoding="utf-8")
    seen: set[str] = set()
    for entry in entries:
        day = date.fromisoformat(entry["published_at"]).isoformat()
        assert re.fullmatch(r"20\d{2}-\d{2}-\d{2}", day)
        assert entry["id"] == f"daily-{day}"
        assert entry["type"] == "daily"
        assert entry["path"] == f"daily/{day}/"
        assert entry["source_cycle"] == f"ai-dev-daily-{day}"
        assert entry["priority"] in {"P0", "P1", "P2", "P3"}
        assert entry["id"] not in seen
        seen.add(entry["id"])
        assert len(entry["title"].strip()) >= 8
        assert len(entry["summary"].strip()) >= 20
        article_file = AREA / entry["path"] / "index.html"
        assert article_file.is_file(), article_file
        article = article_file.read_text(encoding="utf-8")
        assert not re.search(r"\{\{[A-Z_]+\}\}", article)
        assert re.search(r"<h1(?:\s|>)", article)
        assert "https://" in article and "source-note" in article
        assert "更新履歴" in article
        for link in Links(article).links:
            url = link.get("href") or ""
            try:
                validate_href(url)
            except AssertionError:
                if not exact_legacy_href(article_file.relative_to(ROOT).as_posix(), article, url):
                    raise
                print("WARNING: historical 2026-11-16 source link defect retained unchanged; separate correction required")
            parsed = urlsplit(url)
            if parsed.scheme in {"http", "https"}:
                assert parsed.scheme == "https", url
                if parsed.netloc not in {"naojun.jp"}:
                    rel = (link.get("rel") or "")
                    assert link.get("target") == "_blank" and "noopener" in rel and "noreferrer" in rel
    assert len(seen) == len(entries)
    rendered_index = (AREA / "index.html").read_text(encoding="utf-8")
    for entry in entries:
        assert f'href="{entry["path"]}"' in rendered_index
    if not entries:
        assert "初回の記事は未公開" in rendered_index


if __name__ == "__main__":
    validate()
    print("AI Developer Watch smoke: PASS")
