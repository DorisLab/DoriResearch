import { fmt, type Snapshot } from './data';

export type Quote = Snapshot['quotes'][number];
type Point = Quote['history'][number];
type Bar = Required<Point> & { close: number };
type Trend = 'candles' | 'close' | 'yield';

function hasBar(p: Point): p is Bar {
  return p.open != null && p.high != null && p.low != null && p.close != null;
}

export function trendKind(quote: Quote, points: Point[]): Trend {
  if (quote.deltaUnit === 'bp') return 'yield';
  return points.some(hasBar) ? 'candles' : 'close';
}

export const trendLabels = {
  candles: '日 K 线',
  close: '收盘走势（缺少完整日 K 数据）',
  yield: '收益率走势',
};

export function trendFields(kind: Trend): { key: keyof Omit<Point, 'date'>; label: string }[] {
  if (kind !== 'candles') return [{ key: 'close', label: kind === 'yield' ? '收益率' : '收盘' }];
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

export function quoteTooltip(kind: Trend, point: Point, unit: string) {
  const panel = document.createElement('dl');
  panel.className = 'mo-quote-tooltip';
  const rows = [
    [point.date, unit],
    ...trendFields(kind).map(({ key, label }) => [label, fmt(point[key])]),
  ];
  for (const [label, value] of rows) {
    const left = document.createElement('dt');
    const right = document.createElement('dd');
    left.textContent = label;
    right.textContent = value;
    panel.append(left, right);
  }
  return panel;
}
