import { useState } from 'react';
import { DataActions, TableBlock } from '../../ui/DataView';
import { marketCite } from './marketDataView';
import { ObservationDialog, Segments } from './Controls';
import { fmt, ids, md, signed, sum, type Snapshot } from './data';
import type { Ask } from './EtfCard';
function TurnoverRows({
  rows,
  field,
  unit,
}: {
  rows: Snapshot['volume'];
  field: 'amount' | 'volume';
  unit: string;
}) {
  return (
    <table>
      <thead>
        <tr>
          {['交易日', ...['沪市', '深市', '京市'].map((name) => name + '（' + unit + '）')].map(
            (k) => (
              <th key={k}>{k}</th>
            ),
          )}
        </tr>
      </thead>
      <tbody>
        {[...rows].reverse().map((r) => (
          <tr key={r.day}>
            <td>{r.day}</td>
            {r[field].map((v, i) => (
              <td key={i}>{fmt(v)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
function SectorRows({
  rank,
  w,
  period,
}: {
  rank: Snapshot['industry']['rows'];
  w: number;
  period: string;
}) {
  return (
    <table>
      <thead>
        <tr>
          <th>申万一级行业</th>
          <th>{period}相对涨跌（百分点）</th>
        </tr>
      </thead>
      <tbody>
        {rank.map((r) => (
          <tr key={r.code}>
            <td>{r.name}</td>
            <td>{signed(r.excess[w])}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
export function TurnoverCard({ s, ask }: { s: Snapshot; ask: Ask }) {
  const [metric, select] = useState('成交额'),
    [open, show] = useState(false),
    field = metric === '成交额' ? 'amount' : 'volume',
    unit = field === 'amount' ? '亿元' : '万手';
  const rows = s.volume,
    last = rows.at(-1)!,
    series = rows.map((r) => sum(r[field])),
    peak = Math.max(...series),
    latest = series.at(-1)!,
    avg = sum(series.slice(-6, -1)) / 5;
  return (
    <section className="mo-card">
      <div className="mo-heading">
        <h2>三市成交</h2>
        <DataActions
          chart
          label="三市成交"
          read={() => ({
            columns: ['交易日', '三市合计' + metric + '（' + unit + '）'],
            rows: rows.map((row, i) => [row.day, fmt(series[i])]),
            context: '较此前 5 日均值 ' + signed(100 * (latest / avg - 1), 1) + '%',
          })}
          cite={marketCite(
            s,
            ask,
            '三市' + metric,
            [ids.volume, ids.calendar],
            rows[0].day + ' 至 ' + last.day,
          )}
        />
      </div>
      <div className="mo-value">
        {fmt(latest)}
        <small>{unit}</small>
      </div>
      <div className="mo-caption">较此前 5 日均值 {signed(100 * (latest / avg - 1), 1)}%</div>
      <div className="mo-volbars" role="img" aria-label={'近 21 个交易日三市' + metric}>
        {series.map((v, i) => (
          <i
            key={rows[i].day}
            style={{ height: (100 * v) / peak + '%' }}
            title={rows[i].day + '　' + fmt(v) + ' ' + unit}
          />
        ))}
      </div>
      <div className="mo-axis">
        <span>{md(rows[0].day)}</span>
        <span>{md(last.day)}</span>
      </div>
      <button className="text-link" onClick={() => show(true)}>
        三市成交明细
      </button>
      <ObservationDialog title="三市成交明细" open={open} close={() => show(false)}>
        <div className="mo-tools">
          <Segments
            label="成交指标"
            values={['成交额', '成交量']}
            selected={metric}
            change={select}
          />
          <span>{unit}</span>
        </div>
        <TableBlock
          label="三市成交明细"
          cite={(view) => {
            show(false);
            marketCite(s, ask, '三市' + metric + '明细', [ids.volume, ids.calendar])(view);
          }}
        >
          <TurnoverRows rows={rows} field={field} unit={unit} />
        </TableBlock>
      </ObservationDialog>
    </section>
  );
}
function SectorPeriods({ period, set }: { period: string; set: (value: string) => void }) {
  return (
    <Segments
      label="行业比较区间"
      values={['1 日', '5 日', '20 日']}
      selected={period}
      change={set}
    />
  );
}
export function SectorCard({ s, ask }: { s: Snapshot; ask: Ask }) {
  const [period, set] = useState('20 日'),
    [open, show] = useState(false),
    w = parseInt(period);
  const industry = s.industry,
    rank = [...industry.rows].sort((a, b) => b.excess[w] - a.excess[w]),
    shown = [rank[0], rank[1], rank.at(-1)!],
    scale = Math.max(...shown.map((r) => Math.abs(r.excess[w])), 0.01);
  return (
    <section className="mo-card">
      <div className="mo-heading">
        <h2>行业轮动</h2>
        <DataActions
          chart
          label="行业轮动"
          read={() => ({
            columns: ['申万一级行业', period + '相对沪深 300（百分点）'],
            rows: shown.map((r) => [r.name, signed(r.excess[w], 1)]),
            context: industry.start[w] + ' 至 ' + industry.end + ' · 前二 / 末位',
          })}
          cite={marketCite(
            s,
            ask,
            '行业轮动 · ' + period,
            [ids.sw, ids.index, ids.calendar],
            industry.start[w] + ' 至 ' + industry.end,
          )}
        />
      </div>
      <div className="mo-rank-label">
        {period}相对沪深 300 <span>百分点</span>
      </div>
      <div className="mo-ranks">
        {shown.map((r) => (
          <div key={r.code}>
            <label>{r.name}</label>
            <span className="mo-track">
              <i
                style={{
                  width: (Math.abs(r.excess[w]) / scale) * 50 + '%',
                  [r.excess[w] >= 0 ? 'left' : 'right']: '50%',
                  background: r.excess[w] >= 0 ? 'var(--danger)' : 'var(--success)',
                }}
              />
            </span>
            <b>{signed(r.excess[w], 1)}</b>
          </div>
        ))}
      </div>
      <div className="mo-axis">
        <span>
          {md(industry.start[w])} – {md(industry.end)}
        </span>
        <span>前二 / 末位</span>
      </div>
      <button className="text-link" onClick={() => show(true)}>
        全部行业明细
      </button>
      <ObservationDialog title="行业轮动" open={open} close={() => show(false)}>
        <div className="mo-tools">
          <SectorPeriods period={period} set={set} />
          <span>相对沪深 300 · 百分点</span>
        </div>
        <TableBlock
          label="行业明细"
          context={industry.start[w] + ' 至 ' + industry.end + ' · 相对沪深 300'}
          cite={(view) => {
            show(false);
            marketCite(s, ask, '行业轮动 · ' + period, [ids.sw, ids.index, ids.calendar])(view);
          }}
        >
          <SectorRows rank={rank} w={w} period={period} />
        </TableBlock>
      </ObservationDialog>
    </section>
  );
}
