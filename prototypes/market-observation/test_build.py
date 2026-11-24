"""Regression cases for revision ambiguity and the signed offline input boundary."""

from datetime import date
from hashlib import sha256
from pathlib import Path

import pytest
from build import WATCH, Row, Snapshot, checked, etf_days, last_closes, quote_history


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
    assert last_closes([*old_revisions, earlier, latest, latest], "example") == (
        earlier,
        latest,
    )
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


def test_history_keeps_latest_series_and_gaps_at_conflicting_or_missing_closes() -> None:
    latest = quote(24, 124)
    rows = [quote(day, 100 + day) for day in range(1, 25)]
    rows.extend([quote(12, 7, "other"), quote(14, 8), latest])
    rows[14] = quote(15, 9, "other")
    history = quote_history(rows, latest)
    assert len(history) == 20
    assert history[0] == {"date": "2026-11-05", "close": 105}
    assert history[7]["close"] == 112
    assert history[9]["close"] is None
    assert history[10]["close"] is None
    assert history[-1] == {"date": "2026-11-24", "close": 124}


def test_candles_require_one_consistent_complete_bar_from_the_displayed_series() -> None:
    bars = [dict(quote(day, 103), open=101, high=110, low=98) for day in range(10, 16)]
    latest = bars[-1]
    bars.extend([bars[0], dict(bars[0], series_id="other", open=102), dict(bars[1], high=111)])
    bars[2]["open"] = None
    bars[3]["low"] = 105
    bars[4]["high"] = float("inf")
    history = quote_history(bars, latest)
    assert history[0] == {"date": "2026-11-10", "open": 101, "high": 110, "low": 98, "close": 103}
    for point in history[1:-1]:
        assert set(point) == {"date", "close"} and point["close"] == 103
    assert history[-1]["open"] == 101


def test_fixed_pool_requires_every_comparable_member(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    prev, day = date(2026, 11, 19), date(2026, 11, 20)
    base = {
        "share_units": 100,
        "reference_close": 2,
        "share_observation_contiguous": True,
        "previous_share_date": prev,
        "corporate_action_ambiguous": False,
        "flow_schema_version": 2,
        "estimate_status": "estimated",
        "estimated_net_subscription_amount": -10,
        "adjusted_share_change_units": -5,
        "adjusted_share_change_pct": -5,
    }
    rows = [dict(base, trade_date=d, symbol=k) for d in (prev, day) for k in WATCH]
    snap = Snapshot.__new__(Snapshot)
    snap.first = prev
    monkeypatch.setattr(snap, "read", lambda *_args: rows)

    def latest() -> Row:
        return etf_days(snap, [prev, day], [])[0]

    result = latest()
    assert (result["valid"], result["net"], result["previousValue"], result["pct"]) == (
        8,
        -80,
        1600,
        -5,
    )
    rows[0]["reference_close"] = None
    assert latest()["net"] == -80 and latest()["pct"] is None
    rows[-1]["estimated_net_subscription_amount"] = 70
    assert latest()["net"] == 0
    rows[-1]["corporate_action_ambiguous"] = True
    incomplete = latest()
    assert (incomplete["valid"], incomplete["net"], incomplete["pct"]) == (
        7,
        None,
        None,
    )
    assert incomplete["members"][WATCH[-1]]["change"] is None
    rows[-1]["corporate_action_ambiguous"] = False
    rows[-1]["previous_share_date"] = date(2026, 11, 18)
    assert latest()["net"] is None
    rows.pop()
    assert latest()["net"] is None
    rows.append(rows[0])
    with pytest.raises(ValueError, match="重复"):
        latest()
