"""Render a private, offline preview from a pinned Basic edition and verified local objects."""

import argparse
import hashlib
import json
from collections import defaultdict
from collections.abc import Callable
from datetime import date, timedelta
from io import BytesIO
from pathlib import Path
from typing import Any, cast

import pyarrow.parquet as pq

SOURCE = Path(__file__).resolve().parent
BARS = "raw/market/bars_1d_equity"
SECTORS = "raw/market/sw_index_daily"
INDEX = "raw/market/index_daily"
CALENDAR = "raw/reference/trade_calendar"
HOLDINGS = "curated/state_team/etf_disclosed_holding_snapshot"
EQUITY = "curated/state_team/equity_disclosed_holding_snapshot"
type Row = dict[str, Any]
HUIJIN = {
    "central_huijin_investment",
    "central_huijin_asset_management",
    "central_huijin_managed_plan",
}
BENCH = "000300.SH"
MARKETS = ["SH", "SZ", "BJ"]
QUOTES = {
    INDEX: {"000001.SH": "上证指数", BENCH: "沪深 300"},
    "raw/global/hk_equity_index_daily": {"hk_hsi": "恒生指数"},
    "raw/global/us_equity_index_daily": {"sp_500": "标普 500", "nasdaq_composite": "纳斯达克综合"},
    "raw/global/commodity_futures_daily": {"gold": "黄金期货", "wti_oil": "WTI 原油期货"},
    "raw/global/us_treasury_yield_daily": {"us10y": "美国 10 年期国债"},
}


def checked(path: Path, digest: str) -> bytes:
    content = path.read_bytes()
    if hashlib.sha256(content).hexdigest() != digest:
        raise ValueError(f"校验失败：{path.name}")
    return content


class Snapshot:
    def __init__(self, root: Path, digest: str, until: date):
        self.root = root
        self.digest = digest
        self.until = until
        self.first = until - timedelta(days=60)
        self.edition = json.loads(checked(root / "edition.json", digest))
        if self.edition["contract_version"] != "agtime.basic.edition.v1":
            raise ValueError("未知发行类型")
        self.entries = {r["dataset_id"]: r for r in self.edition["datasets"]}

    def read(self, name: str, columns: list[str], day: str, since: date | None) -> list[Row]:
        entry = self.entries[name]
        if entry["status"] != "available":
            raise ValueError(f"{name} 在本期不可用")
        digest = entry["manifest_sha256"]
        manifest = json.loads(checked(self.root / "datasets" / f"{digest}.json", digest))
        if manifest["spec"]["dataset_id"] != name:
            raise ValueError(f"{name} 清单不匹配")
        rows: list[Row] = []
        read_table = cast(Callable[..., Any], pq.read_table)
        for part in manifest["files"]:
            bounds = part["dates"]
            if bounds and (
                bounds["start"] > str(self.until) or (since and bounds["end"] < str(since))
            ):
                continue
            key = part["sha256"]
            raw = checked(self.root / "objects" / f"{key}.parquet", key)
            for row in read_table(BytesIO(raw), columns=columns).to_pylist():
                if row[day] <= self.until and (since is None or row[day] >= since):
                    rows.append(row)
        return rows


def by_day(rows: list[Row], field: str) -> dict[date, Row]:
    index = {r[field]: r for r in rows}
    if len(index) != len(rows):
        raise ValueError(f"单一序列在同一 {field} 有重复记录")
    return index


def turnover(snapshot: Snapshot, calendar: list[date]) -> list[Row]:
    cols = ["trade_date", "symbol", "exchange", "adj_type", "amount", "volume"]
    groups: dict[date, list[Row]] = defaultdict(list)
    for row in snapshot.read(BARS, cols, "trade_date", snapshot.first):
        if row["exchange"] in MARKETS and row["adj_type"] == "none":
            groups[row["trade_date"]].append(row)
    values = []
    days = [d for d in calendar if d <= max(groups)][-21:]
    if len(days) < 21:
        raise ValueError("三市交易日不足")
    for day in days:
        daily = groups[day]
        if {r["exchange"] for r in daily} != set(MARKETS) or len(
            {r["symbol"] for r in daily}
        ) != len(daily):
            raise ValueError(f"{day} 三市样本不完整或有重复证券")
        values.append(
            {
                "day": str(day),
                "n": len(daily),
                **{
                    metric: [
                        sum(r[metric] for r in daily if r["exchange"] == market) / scale
                        for market in MARKETS
                    ]
                    for metric, scale in [("amount", 1e8), ("volume", 1e4)]
                },
            }
        )
    return values


def sector_returns(snapshot: Snapshot, dates: list[date], indices: list[Row]) -> Row:
    columns = ["trade_date", "symbol", "name", "close", "classification_version", "level"]
    sw = [
        r
        for r in snapshot.read(SECTORS, columns, "trade_date", snapshot.first)
        if r["classification_version"] == "SW2021" and r["level"] == "L1"
    ]
    bench = by_day([r for r in indices if r["symbol"] == BENCH], "trade_date")
    last = min(max(r["trade_date"] for r in sw), max(bench))
    days = [d for d in dates if d <= last][-21:]
    if len(days) != 21 or any(not (bench.get(d, {}).get("close") or 0) > 0 for d in days):
        raise ValueError("沪深 300 缺少共同收盘")
    sectors: dict[str, list[Row]] = defaultdict(list)
    for r in sw:
        sectors[r["symbol"]].append(r)
    rows = []
    for symbol, group in sectors.items():
        points = by_day(group, "trade_date")
        if any(not (points.get(d, {}).get("close") or 0) > 0 for d in days):
            continue
        excess = {
            n: round(
                100
                * (
                    points[last]["close"] / points[days[-n - 1]]["close"]
                    - bench[last]["close"] / bench[days[-n - 1]]["close"]
                ),
                3,
            )
            for n in (1, 5, 20)
        }
        rows.append({"name": points[last]["name"], "code": symbol, "excess": excess})
    if not rows:
        raise ValueError("无可比行业")
    return {"rows": rows, "start": {n: str(days[-n - 1]) for n in (1, 5, 20)}, "end": str(last)}


def disclosures(snapshot: Snapshot) -> dict[str, list[Row]]:
    columns = [
        "symbol",
        "report_period_end",
        "announcement_date",
        "entity_id",
        "holder_name_raw",
        "held_share",
        "held_ratio_pct",
        "holder_scope",
        "evidence_status",
    ]
    grouped: dict[tuple[str, date], list[Row]] = defaultdict(list)
    for r in snapshot.read(HOLDINGS, columns, "announcement_date", None):
        if (
            r["entity_id"] in HUIJIN
            and r["holder_scope"] == "major_holders"
            and r["evidence_status"] == "verified"
        ):
            grouped[r["symbol"], r["report_period_end"]].append(r)
    funds: dict[str, list[Row]] = defaultdict(list)
    for (symbol, period), g in sorted(grouped.items()):
        ids = {r["entity_id"] for r in g}
        if len(g) != len(ids):
            raise ValueError("同基金、同报告期有重复的主体记录")
        if any(r["held_share"] is None or r["held_ratio_pct"] is None for r in g):
            continue
        holders = [
            {
                "id": r["entity_id"],
                "name": r["holder_name_raw"],
                "shares": int(r["held_share"]),
                "ratio": r["held_ratio_pct"],
                "ann": str(r["announcement_date"]),
            }
            for r in sorted(g, key=lambda r: r["entity_id"])
        ]
        funds[symbol].append(
            {
                "period": str(period),
                "ann": max(h["ann"] for h in holders),
                "shares": sum(h["shares"] for h in holders),
                "ratio": round(sum(h["ratio"] for h in holders), 2),
                "holders": holders,
            }
        )
    if not any(len(records) >= 2 for records in funds.values()):
        raise ValueError("本预览至少需要两期可比披露")
    return funds


def equity_comparison(snapshot: Snapshot) -> Row:
    columns = [
        "report_period_end",
        "announcement_date",
        "symbol",
        "entity_id",
        "holder_name_raw",
        "holder_scope",
        "held_share",
        "evidence_status",
    ]
    # A half year of announcements covers the two quarter ends illustrated in this edition.
    rows = snapshot.read(EQUITY, columns, "announcement_date", snapshot.until - timedelta(days=168))
    periods = sorted(
        {
            r["report_period_end"]
            for r in rows
            if r["report_period_end"].strftime("%m-%d") in {"03-31", "06-30", "09-30", "12-31"}
        }
    )[-2:]
    if len(periods) != 2:
        return {}
    pairs: dict[tuple[str, ...], dict[date, list[Row]]] = defaultdict(lambda: defaultdict(list))
    for r in rows:
        if (
            r["report_period_end"] in periods
            and r["held_share"] is not None
            and r["evidence_status"] in {"provider_structured", "verified"}
        ):
            key = tuple(r[k] for k in ["symbol", "entity_id", "holder_name_raw", "holder_scope"])
            pairs[key][r["report_period_end"]].append(r)
    matched = [
        (key, a[0], b[0])
        for key, group in pairs.items()
        if len(a := group.get(periods[0], [])) == 1 and len(b := group.get(periods[1], [])) == 1
    ]
    if not matched:
        return {}
    return {
        "start": str(periods[0]),
        "end": str(periods[1]),
        "pairs": len(matched),
        "stocks": len({key[0] for key, _, _ in matched}),
        "entities": len({key[1] for key, _, _ in matched}),
        "flat": sum(a["held_share"] == b["held_share"] for _, a, b in matched),
        "ann": str(max(b["announcement_date"] for _, _, b in matched)),
    }


def last_closes(rows: list[Row], code: str) -> tuple[Row, Row] | None:
    # Only adjacent market dates are compared. Older revisions cannot affect this pair.
    observations: dict[date, list[Row]] = defaultdict(list)
    for row in rows:
        if row["instrument_code"] == code and row["close"] is not None:
            observations[row["market_date"]].append(row)
    recent = sorted(observations)[-2:]
    if len(recent) != 2:
        return None
    pair = []
    for day in recent:
        records = observations[day]
        if len({(r["close"], r["unit"], r["series_id"]) for r in records}) != 1:
            return None
        pair.append(records[0])
    if (pair[0]["unit"], pair[0]["series_id"]) != (pair[1]["unit"], pair[1]["series_id"]):
        return None
    return pair[0], pair[1]


def quotes(snapshot: Snapshot, indices: list[Row]) -> list[Row]:
    rows = []
    for source, names in QUOTES.items():
        if source == INDEX:
            data = [
                {
                    "market_date": r["trade_date"],
                    "instrument_code": r["symbol"],
                    "unit": "point",
                    "series_id": r["symbol"],
                    "close": r["close"],
                }
                for r in indices
            ]
        else:
            cols = ["market_date", "instrument_code", "close", "quality", "unit", "series_id"]
            data = [
                r
                for r in snapshot.read(source, cols, "market_date", snapshot.first)
                if r["quality"] == "ok"
            ]
        for code, name in names.items():
            pair = last_closes(data, code)
            if pair is None:
                continue
            old, new = pair
            first, last = old["market_date"], new["market_date"]
            previous, price = old["close"], new["close"]
            bond = code == "us10y"
            unit = {
                "percent": "%",
                "usd_per_ounce": "美元/盎司",
                "usd_per_barrel": "美元/桶",
                "point": "点",
            }[new["unit"]]
            rows.append(
                {
                    "name": name,
                    "code": code,
                    "date": str(last),
                    "base": str(first),
                    "price": price,
                    "unit": unit,
                    "change": (price - previous) * 100 if bond else (price / previous - 1) * 100,
                    "deltaUnit": "bp" if bond else "%",
                    "source": source,
                }
            )
    return rows


def build(snapshot: Snapshot) -> Row:
    cal = snapshot.read(
        CALENDAR, ["trade_date", "is_open", "exchange"], "trade_date", snapshot.first
    )
    days = sorted({r["trade_date"] for r in cal if r["is_open"] and r["exchange"] == "CN"})
    indices = snapshot.read(INDEX, ["trade_date", "symbol", "close"], "trade_date", snapshot.first)
    identities = sorted({CALENDAR, HOLDINGS, EQUITY, SECTORS, BARS, *QUOTES})
    return {
        "edition": snapshot.edition["sequence"],
        "digest": snapshot.digest,
        "cutoff": str(snapshot.until),
        "manifests": {k: snapshot.entries[k]["manifest_sha256"] for k in identities},
        "volume": turnover(snapshot, days),
        "industry": sector_returns(snapshot, days, indices),
        "funds": disclosures(snapshot),
        "equity": equity_comparison(snapshot),
        "quotes": quotes(snapshot, indices),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("edition", type=Path)
    parser.add_argument("--sha256", required=True)
    parser.add_argument("--as-of", required=True, type=date.fromisoformat)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    data = build(Snapshot(args.edition, args.sha256, args.as_of))
    page = (SOURCE / "page.html").read_text(encoding="utf-8")
    parts = {
        "/*STYLE*/": (SOURCE / "page.css").read_text(encoding="utf-8"),
        "/*DATA*/": json.dumps(data, ensure_ascii=False, allow_nan=False).replace("<", r"\u003c"),
        "/*APP*/": (SOURCE / "page.js").read_text(encoding="utf-8"),
    }
    for marker, content in parts.items():
        page = page.replace(marker, content)
    args.output.parent.mkdir(exist_ok=True, parents=True)
    args.output.write_text(page, encoding="utf-8")


if __name__ == "__main__":
    main()
