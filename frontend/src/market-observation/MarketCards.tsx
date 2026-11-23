import { useState } from 'react';
import { DotsThree } from '@phosphor-icons/react/dist/csr/DotsThree';
import { ObservationDialog, IconAction, Segments } from './Controls';
import { MarketTable } from './Detail';
import { fmt, ids, md, reference, signed, sum, type Snapshot } from './data';
import type { Ask } from './EtfCard';
function TurnoverRows({ rows, field }: { rows: Snapshot['volume']; field: 'amount' | 'volume' }) {
  return (
    <table>
      <thead>
        <tr>
          {['交易日', '沪市', '深市', '京市'].map((k) => (
            <th key={k}>{k}</th>
          ))}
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
          <th>{period}相对涨跌</th>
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
        <IconAction label="三市成交明细" onClick={() => show(true)}>
          <DotsThree />
        </IconAction>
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
        <TurnoverRows rows={rows} field={field} />
        <button
          className="text-link mo-follow"
          onClick={() => {
            show(false);
            ask(
              '哪一市对这次成交变化贡献最大？',
              reference(
                s,
                '三市' + metric + ' · ' + last.day,
                {
                  市场: ['沪', '深', '京'],
                  单位: unit,
                  最近六日: rows.slice(-6).map((r) => [r.day, r[field]]),
                },
                [ids.volume, ids.calendar],
              ),
            );
          }}
        >
          引用这组数据提问 ↗
        </button>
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
    leader = rank[0],
    shown = [rank[0], rank[1], rank.at(-1)!],
    scale = Math.max(...shown.map((r) => Math.abs(r.excess[w])), 0.01);
  return (
    <section className="mo-card">
      <div className="mo-heading">
        <h2>行业轮动</h2>
        <IconAction label="全部行业明细" onClick={() => show(true)}>
          <DotsThree />
        </IconAction>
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
      <ObservationDialog title="行业轮动" open={open} close={() => show(false)}>
        <div className="mo-tools">
          <SectorPeriods period={period} set={set} />
          <span>相对沪深 300 · 百分点</span>
        </div>
        <SectorRows rank={rank} w={w} period={period} />
        <button
          className="text-link mo-follow"
          onClick={() => {
            show(false);
            ask(
              leader.name + '与大盘的差距在哪几天拉开？',
              reference(
                s,
                leader.name + ' · ' + period,
                {
                  比较区间: [industry.start[w], industry.end],
                  基准: '沪深300',
                  单位: '百分点',
                  头名: leader,
                },
                [ids.sw, ids.index, ids.calendar],
              ),
            );
          }}
        >
          引用领涨行业提问 ↗
        </button>
      </ObservationDialog>
    </section>
  );
}
export function Quotes({ s }: { s: Snapshot }) {
  const [open, show] = useState(false);
  return (
    <section className="mo-quotes">
      <div className="mo-heading">
        <h2>市场概览</h2>
        <button className="text-link" onClick={() => show(true)}>
          全部行情
        </button>
      </div>
      <div className="mo-quote-row">
        {['000001.SH', 'sp_500', 'gold', 'us10y']
          .map((code) => s.quotes.find((q) => q.code === code))
          .filter((q) => !!q)
          .map((q) => (
            <div key={q.code}>
              <div>
                {q.name}
                <time>{md(q.date)}</time>
              </div>
              <strong>
                {fmt(q.price)}
                {q.unit === '%' ? '%' : ''}
              </strong>
              <small>
                {signed(q.change)}
                {q.deltaUnit}
              </small>
            </div>
          ))}
      </div>
      <ObservationDialog title="市场概览" open={open} close={() => show(false)}>
        <MarketTable s={s} />
      </ObservationDialog>
    </section>
  );
}
