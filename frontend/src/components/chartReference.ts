import { dataText, type DataView } from '../../ui/DataView';
import type { Reference, Target } from '../types';
import type { ChartView } from './chartView';

export function dataReference(
  source: Target,
  locator: string,
  data: DataView,
  view?: ChartView,
): Reference {
  const quote = [data.context, dataText(data)].filter(Boolean).join('\n');
  if (new Blob([JSON.stringify(quote)]).size > 20 * 1024 * 1024 - 32_000)
    throw Error('此视图超过 20 MiB 附件上限');
  return {
    schemaVersion: 1,
    source,
    kind: view ? 'chart' : 'text',
    locator,
    quote,
    createdAt: new Date().toISOString(),
    ...(view && {
      chart: {
        metric: source.title.slice(0, 100),
        runIds: source.kind === 'run' ? [source.id] : [],
        date: visibleDateRange(data),
        values: {},
        zoom: [...view.zoom] as [number, number],
        hidden: [...view.hidden],
      },
    }),
  };
}

function visibleDateRange({ rows }: DataView) {
  let first = '';
  let last = '';
  for (const row of rows) {
    const date = row.find((cell) => /^\d{4}-\d{2}-\d{2}(?:$|T| )/.test(cell))?.slice(0, 10);
    if (!date) continue;
    if (!first || date < first) first = date;
    if (date > last) last = date;
  }
  if (!first) return '无日期维度';
  return first === last ? first : first + ' 至 ' + last;
}
