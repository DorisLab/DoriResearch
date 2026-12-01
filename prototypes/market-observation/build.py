"""Render a private, offline preview from a pinned Basic edition and verified local objects."""

import argparse
import hashlib
import json
import subprocess
from collections import defaultdict
from collections.abc import Callable
from datetime import date, timedelta
from io import BytesIO
from itertools import pairwise
from math import isfinite
from pathlib import Path
from typing import Any, cast

import pyarrow.parquet as pq

SOURCE = Path(__file__).resolve().parent
BARS = "raw/market/bars_1d_equity"
SECTORS = "raw/market/sw_index_daily"
INDEX = "raw/market/index_daily"
CALENDAR = "raw/reference/trade_calendar"
HOLDINGS = "curated/state_team/etf_disclosed_holding_snapshot"
type Row = dict[str, Any]
HUIJIN = {
    "central_huijin_investment",
    "central_huijin_asset_management",
    "central_huijin_managed_plan",
}
FLOW = "curated/fund/etf_flow_daily"
BROAD = (
    "510050.SH",
    "510300.SH",
    "159919.SZ",
    "510500.SH",
    "512100.SH",
    "159915.SZ",
    "588080.SH",
)
WATCH = (*BROAD, "510230.SH")
BENCH = "000300.SH"
MARKETS = ["SH", "SZ", "BJ"]
QUOTES = {
    INDEX: {
        "000001.SH": "上证指数",
        "000985.CSI": "中证全指",
        "000688.SH": "科创 50",
        "399006.SZ": "创业板指",
    },
    "raw/global/hk_equity_index_daily": {"hk_hsi": "恒生指数", "hk_hstech": "恒生科技"},
    "raw/global/jp_equity_index_daily": {"nikkei_225": "日经 225"},
    "raw/global/kr_equity_index_daily": {"kospi": "韩国 KOSPI"},
    "raw/global/us_equity_index_daily": {
        "sp_500": "标普 500",
        "nasdaq_composite": "纳斯达克综合",
        "sox": "费城半导体",
    },
    "raw/global/fx_daily": {"usd_cny_cfets_2300": "美元兑人民币 23:00 参考价"},
    "raw/global/commodity_futures_daily": {
        "gold": "黄金期货",
        "wti_oil": "WTI 原油期货",
    },
    "raw/global/us_treasury_yield_daily": {"us10y": "美国 10 年期国债收益率"},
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

    def read(
        self, name: str, columns: list[str], day: str, since: date | None
    ) -> list[Row]:
        entry = self.entries[name]
        if entry["status"] != "available":
            raise ValueError(f"{name} 在本期不可用")
        digest = entry["manifest_sha256"]
        manifest = json.loads(
            checked(self.root / "datasets" / f"{digest}.json", digest)
        )
        if manifest["spec"]["dataset_id"] != name:
            raise ValueError(f"{name} 清单不匹配")
        rows: list[Row] = []
        read_table = cast(Callable[..., Any], pq.read_table)
        for part in manifest["files"]:
            bounds = part["dates"]
            if bounds and (
                bounds["start"] > str(self.until)
                or (since and bounds["end"] < str(since))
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
    columns = [
        "trade_date",
        "symbol",
        "name",
        "close",
        "classification_version",
        "level",
    ]
    sw = [
        r
        for r in snapshot.read(SECTORS, columns, "trade_date", snapshot.first)
        if r["classification_version"] == "SW2021" and r["level"] == "L1"
    ]
    bench = by_day([r for r in indices if r["symbol"] == BENCH], "trade_date")
    last = max(r["trade_date"] for r in sw)
    days = [d for d in dates if d <= last][-21:]
    if len(days) != 21:
        raise ValueError("行业交易日不足")
    periods = (1, 5, 20)
    benchmark = {
        n: 100 * (bench[last]["close"] / bench[days[-n - 1]]["close"] - 1)
        for n in periods
        if all((bench.get(d, {}).get("close") or 0) > 0 for d in (last, days[-n - 1]))
    }
    sectors: dict[str, list[Row]] = defaultdict(list)
    for r in sw:
        sectors[r["symbol"]].append(r)
    rows = []
    for symbol, group in sectors.items():
        points = by_day(group, "trade_date")
        if any(not (points.get(d, {}).get("close") or 0) > 0 for d in days):
            continue
        actual = {
            n: 100 * (points[last]["close"] / points[days[-n - 1]]["close"] - 1)
            for n in periods
        }
        rows.append(
            {
                "name": points[last]["name"],
                "code": symbol,
                "actual": {n: round(value, 3) for n, value in actual.items()},
                "excess": {
                    n: round(actual[n] - value, 3) for n, value in benchmark.items()
                },
            }
        )
    if not rows:
        raise ValueError("无可比行业")
    return {
        "rows": rows,
        "start": {n: str(days[-n - 1]) for n in (1, 5, 20)},
        "end": str(last),
    }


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
    if (pair[0]["unit"], pair[0]["series_id"]) != (
        pair[1]["unit"],
        pair[1]["series_id"],
    ):
        return None
    return pair[0], pair[1]


PRICE_FIELDS = ("open", "high", "low", "close")


def quote_point(day: date, records: list[Row]) -> Row:
    closes = {r["close"] for r in records}
    close = next(iter(closes)) if len(closes) == 1 else None
    point = {
        "date": str(day),
        "close": close if close is not None and isfinite(close) else None,
    }
    bars = {tuple(r.get(field) for field in PRICE_FIELDS) for r in records}
    if len(bars) != 1:
        return point
    opening, high, low, closing = next(iter(bars))
    if opening is None or high is None or low is None or closing is None:
        return point
    if (
        all(map(isfinite, (opening, high, low, closing)))
        and low <= min(opening, closing) <= max(opening, closing) <= high
    ):
        point.update(open=opening, high=high, low=low)
    return point


def quote_history(rows: list[Row], latest: Row) -> list[Row]:
    """Keep each observed date, using only the series and unit of the displayed close."""
    days: dict[date, list[Row]] = defaultdict(list)
    for row in rows:
        if row["instrument_code"] != latest["instrument_code"]:
            continue
        values = days[row["market_date"]]
        if (
            row["series_id"] == latest["series_id"]
            and row["unit"] == latest["unit"]
            and row["close"] is not None
        ):
            values.append(row)
    return [
        quote_point(day, days[day])
        for day in sorted(d for d in days if d <= latest["market_date"])[-20:]
    ]


def quotes(snapshot: Snapshot, indices: list[Row]) -> list[Row]:
    rows = []
    for source, names in QUOTES.items():
        if snapshot.entries.get(source, {}).get("status") != "available":
            continue
        if source == INDEX:
            data = [
                {
                    "market_date": r["trade_date"],
                    "instrument_code": r["symbol"],
                    "unit": "point",
                    "series_id": r["symbol"],
                    **{field: r[field] for field in PRICE_FIELDS},
                }
                for r in indices
            ]
        else:
            cols = [
                "market_date",
                "instrument_code",
                *PRICE_FIELDS,
                "quality",
                "unit",
                "series_id",
            ]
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
                "CNY per USD": "元/美元",
            }[new["unit"]]
            rows.append(
                {
                    "name": name,
                    "code": code,
                    "date": str(last),
                    "base": str(first),
                    "price": price,
                    "unit": unit,
                    "change": (price - previous) * 100
                    if bond
                    else (price / previous - 1) * 100,
                    "deltaUnit": "bp" if bond else "%",
                    "source": source,
                    "history": quote_history(data, new),
                }
            )
    return rows


def flow_member(row: Row, previous: date) -> Row:
    comparable = (
        row["flow_schema_version"] == 2
        and row["share_observation_contiguous"]
        and row["previous_share_date"] == previous
        and row["corporate_action_ambiguous"] is False
    )
    amount = row["estimated_net_subscription_amount"]
    return {
        "shares": row["share_units"],
        "change": row["adjusted_share_change_units"] if comparable else None,
        "pct": row["adjusted_share_change_pct"] if comparable else None,
        "amount": amount
        if comparable and row["estimate_status"] == "estimated"
        else None,
    }


def prior_pool_value(rows: list[Row], expected: int) -> float | None:
    if len(rows) != expected or any(
        not (r["share_units"] or 0) > 0 or not (r["reference_close"] or 0) > 0
        for r in rows
    ):
        return None
    return float(sum(r["share_units"] * r["reference_close"] for r in rows))


def etf_days(snapshot: Snapshot, calendar: list[date], indices: list[Row]) -> list[Row]:
    columns = [
        "symbol",
        "trade_date",
        "previous_share_date",
        "share_units",
        "adjusted_share_change_units",
        "adjusted_share_change_pct",
        "estimated_net_subscription_amount",
        "estimate_status",
        "share_observation_contiguous",
        "corporate_action_ambiguous",
        "flow_schema_version",
        "reference_close",
    ]
    rows = snapshot.read(FLOW, columns, "trade_date", snapshot.first)
    indexed = {(r["trade_date"], r["symbol"]): r for r in rows if r["symbol"] in WATCH}
    if len(indexed) != sum(r["symbol"] in WATCH for r in rows):
        raise ValueError("固定池存在同日重复份额记录")
    shanghai = by_day([r for r in indices if r["symbol"] == "000001.SH"], "trade_date")
    days = calendar[-21:]
    series = []
    for prev, day in pairwise(days):
        funds = {
            code: flow_member(indexed[day, code], prev)
            for code in WATCH
            if (day, code) in indexed
        }
        valid = [m["amount"] for m in funds.values() if m["amount"] is not None]
        net = sum(valid) if len(valid) == len(WATCH) else None
        previous_rows = [
            indexed[prev, code] for code in WATCH if (prev, code) in indexed
        ]
        previous_value = prior_pool_value(previous_rows, len(WATCH))
        series.append(
            {
                "day": str(day),
                "previous": str(prev),
                "index": shanghai.get(day, {}).get("close"),
                "valid": len(valid),
                "net": net,
                "previousValue": previous_value,
                "pct": 100 * net / previous_value
                if net is not None and previous_value
                else None,
                "members": funds,
            }
        )
    return series


def build(snapshot: Snapshot) -> Row:
    cal = snapshot.read(
        CALENDAR, ["trade_date", "is_open", "exchange"], "trade_date", snapshot.first
    )
    days = sorted(
        {r["trade_date"] for r in cal if r["is_open"] and r["exchange"] == "CN"}
    )
    indices = snapshot.read(
        INDEX, ["trade_date", "symbol", *PRICE_FIELDS], "trade_date", snapshot.first
    )
    identities = sorted({CALENDAR, HOLDINGS, SECTORS, BARS, FLOW, *QUOTES})
    return {
        "edition": snapshot.edition["sequence"],
        "digest": snapshot.digest,
        "cutoff": str(snapshot.until),
        "manifests": {
            k: snapshot.entries[k]["manifest_sha256"]
            for k in identities
            if snapshot.entries.get(k, {}).get("status") == "available"
        },
        "volume": turnover(snapshot, days),
        "industry": sector_returns(snapshot, days, indices),
        "funds": disclosures(snapshot),
        "flow": etf_days(snapshot, days, indices),
        "broad": BROAD,
        "quotes": quotes(snapshot, indices),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("edition", type=Path)
    parser.add_argument("--sha256", required=True)
    parser.add_argument("--as-of", required=True, type=date.fromisoformat)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument(
        "--snapshot-output", type=Path, help="可选的客户端评审 JSON 输出"
    )
    args = parser.parse_args()
    data = build(Snapshot(args.edition, args.sha256, args.as_of))
    encoded = json.dumps(data, ensure_ascii=False, allow_nan=False)
    if args.snapshot_output:
        args.snapshot_output.parent.mkdir(parents=True, exist_ok=True)
        temporary = args.snapshot_output.with_suffix(".json.tmp")
        temporary.write_text(encoded, encoding="utf-8")
        temporary.replace(args.snapshot_output)
    subprocess.run(
        ["node", str(SOURCE / "bundle.mjs"), str(args.output.resolve())],
        input=encoded,
        encoding="utf-8",
        check=True,
    )


if __name__ == "__main__":
    main()
