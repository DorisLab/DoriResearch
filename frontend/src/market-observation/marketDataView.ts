import type { DataView } from '../../ui/DataView';
import { fmt, ids, names, reference, signed, yi, type Snapshot } from './data';
import type { Ask } from './EtfCard';

export function marketCite(
  s: Snapshot,
  ask: Ask,
  title: string,
  sources: string[],
  chartRange?: string,
) {
  return (view: DataView) => ask('', { ...reference(s, title, view, sources), chartRange });
}
export function flowView(s: Snapshot, fund: string): DataView {
  const pool = fund === 'pool';
  const latest = s.flow.at(-1)!;
  return {
    context: pool
      ? '汇金披露相关的 8 只 ETF，全体持有人估算净申赎。最新交易日 ' +
        latest.day +
        '，占上日样本规模 ' +
        signed(latest.pct) +
        '%。'
      : names[fund] + ' · ' + fund,
    columns: ['交易日', pool ? '估算净申赎（亿元）' : '份额变化（亿份）', '上证指数（点）'],
    rows: s.flow.map((d) => [
      d.day,
      signed(yi(pool ? d.net : d.members[fund]?.change)),
      fmt(d.index),
    ]),
  };
}
export const flowSources = [ids.flow, ids.calendar, ids.index];
