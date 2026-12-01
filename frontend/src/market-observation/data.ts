export interface Member {
  shares: number | null;
  change: number | null;
  pct: number | null;
  amount: number | null;
}
export interface Day {
  day: string;
  previous: string;
  index: number | null;
  valid: number;
  net: number | null;
  previousValue: number | null;
  pct: number | null;
  members: Record<string, Member | undefined>;
}
export interface Report {
  period: string;
  ann: string;
  shares: number;
  ratio: number;
  holders: { id: string; name: string; shares: number; ratio: number; ann: string }[];
}
export interface Snapshot {
  edition: number;
  digest: string;
  cutoff: string;
  manifests: Record<string, string>;
  broad: string[];
  flow: Day[];
  funds: Record<string, Report[]>;
  volume: { day: string; n: number; amount: number[]; volume: number[] }[];
  industry: {
    rows: {
      name: string;
      code: string;
      actual: Record<string, number>;
      excess: Partial<Record<string, number>>;
    }[];
    start: Record<string, string>;
    end: string;
  };
  quotes: {
    name: string;
    code: string;
    date: string;
    base: string;
    price: number;
    unit: string;
    change: number;
    deltaUnit: string;
    source: string;
    history: { date: string; close: number | null; open?: number; high?: number; low?: number }[];
  }[];
}
export const names: Record<string, string> = {
  '510050.SH': '上证 50 ETF',
  '510300.SH': '华泰柏瑞沪深 300 ETF',
  '159919.SZ': '嘉实沪深 300 ETF',
  '510500.SH': '中证 500 ETF',
  '512100.SH': '中证 1000 ETF',
  '159915.SZ': '创业板 ETF',
  '588080.SH': '易方达科创板 50 ETF',
  '510230.SH': '金融 ETF',
};
export const ids = {
  flow: 'curated/fund/etf_flow_daily',
  calendar: 'raw/reference/trade_calendar',
  index: 'raw/market/index_daily',
  sw: 'raw/market/sw_index_daily',
  volume: 'raw/market/bars_1d_equity',
  reports: 'curated/state_team/etf_disclosed_holding_snapshot',
};
export const fmt = (n: number | null | undefined, digits = 2) =>
  n == null
    ? '—'
    : n.toLocaleString('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const signed = (n: number | null | undefined, digits = 2) =>
  n == null ? '—' : (n > 0 ? '+' : '') + fmt(n, digits);
export const quotePriceDigits = (unit: string) => (unit === '元/美元' ? 4 : 2);
export const changeDirection = (value: number | undefined) => {
  if (value === undefined || value === 0) return 'flat';
  return value > 0 ? 'up' : 'down';
};
export const turnoverTitle = '沪深北成交';
export const yi = (n: number | null | undefined) => (n == null ? null : n / 1e8);
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const md = (s: string) => s.slice(5).replace('-', '/');
export interface Ref {
  chartRange?: string;
  title: string;
  detail: unknown;
  edition: number;
  sha256: string;
  manifests: Record<string, string>;
}
export function reference(s: Snapshot, title: string, detail: unknown, keys: string[]): Ref {
  return {
    title,
    detail,
    edition: s.edition,
    sha256: s.digest,
    manifests: Object.fromEntries(keys.map((k) => [k, s.manifests[k]])),
  };
}
export interface Draft {
  question: string;
  reference: Ref;
}
export const draftKey = 'dorislab.market-observation.prototype.draft.v1';
export function readDraft(): Draft | null {
  try {
    const saved = JSON.parse(localStorage.getItem(draftKey) ?? 'null');
    return typeof saved?.question === 'string' && saved.reference?.title ? saved : null;
  } catch {
    return null;
  }
}
