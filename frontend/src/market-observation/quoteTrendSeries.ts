import { marketTooltip } from './Controls';
import { fmt, type Snapshot } from './data';

export type Quote = Snapshot['quotes'][number];
type Point = Quote['history'][number];
type Bar = Required<Point> & { close: number };
type Trend = 'candles' | 'close' | 'yield' | 'reference';

function hasBar(p: Point): p is Bar {
  return p.open != null && p.high != null && p.low != null && p.close != null;
}

export function trendKind(quote: Quote, points: Point[]): Trend {
  if (quote.deltaUnit === 'bp') return 'yield';
  if (quote.code === 'usd_cny_cfets_2300') return 'reference';
  return points.some(hasBar) ? 'candles' : 'close';
}

export const trendLabels = {
  candles: '日 K 线',
  close: '收盘走势（缺少完整日 K 数据）',
  yield: '收益率走势',
  reference: '走势',
};

export function trendFields(kind: Trend): { key: keyof Omit<Point, 'date'>; label: string }[] {
  if (kind !== 'candles') {
    const label = { yield: '收益率', close: '收盘', reference: '参考价' }[kind];
    return [{ key: 'close', label }];
  }
  return [
    { key: 'open', label: '开盘' },
    { key: 'high', label: '最高' },
    { key: 'low', label: '最低' },
    { key: 'close', label: '收盘' },
  ];
}

export function quoteSeries(kind: Trend, points: Point[], styles: CSSStyleDeclaration) {
  const token = (key: string) => styles.getPropertyValue(key).trim();
  if (kind === 'candles') {
    const up = token('--danger');
    const down = token('--success');
    return {
      type: 'candlestick',
      barMaxWidth: 32,
      data: points.map((p) =>
        hasBar(p) ? [p.open, p.close, p.low, p.high] : ['-', '-', '-', '-'],
      ),
      itemStyle: {
        color: up,
        borderColor: up,
        color0: down,
        borderColor0: down,
        borderColorDoji: token('--muted'),
      },
    };
  }
  return {
    type: 'line',
    data: points.map((p) => p.close),
    showSymbol: points.length <= 5,
    symbolSize: 6,
    connectNulls: false,
    itemStyle: { color: token('--accent') },
    lineStyle: { width: 2 },
  };
}

export function quoteTooltip(kind: Trend, point: Point, unit: string, digits: number) {
  return marketTooltip([
    [point.date, unit],
    ...trendFields(kind).map(({ key, label }) => [label, fmt(point[key], digits)]),
  ]);
}
