"""Regression cases for revision ambiguity and the signed offline input boundary."""

from datetime import date
from hashlib import sha256
from pathlib import Path

import pytest
from build import Row, checked, last_closes


def quote(day: int, price: float, series: str = "original") -> Row:
    return {
        "market_date": date(2026, 11, day),
        "instrument_code": "example",
        "unit": "point",
        "series_id": series,
        "close": price,
    }


def test_only_the_last_two_unambiguous_market_days_are_compared() -> None:
    old_revisions = [quote(16, 3), quote(16, 5)]
    earlier, latest = quote(18, 8), quote(19, 9)
    assert last_closes([*old_revisions, earlier, latest, latest], "example") == (earlier, latest)
    assert last_closes([earlier, latest, quote(19, 10)], "example") is None
    assert last_closes([earlier, quote(19, 9, "replacement")], "example") is None


def test_changed_input_is_rejected(tmp_path: Path) -> None:
    path = tmp_path / "edition.json"
    path.write_bytes(b"edition")
    digest = sha256(path.read_bytes()).hexdigest()
    assert checked(path, digest) == b"edition"
    path.write_bytes(b"revision")
    with pytest.raises(ValueError, match="校验失败"):
        checked(path, digest)
