import { useState } from 'react';
import { ArrowUpRight } from '@phosphor-icons/react/dist/csr/ArrowUpRight';
import { SelectField } from '../../ui/SelectField';
import { FlowChart } from './FlowChart';
import { FlowDetail, Holdings } from './Detail';
import { ObservationDialog } from './Controls';
import { fmt, ids, names, reference, signed, yi, type Ref, type Snapshot } from './data';
export type Ask = (question: string, ref: Ref) => void;
const poolLabel = '汇金披露相关 ETF';
function Legend({ pool }: { pool: boolean }) {
  return (
    <div className="mo-legend">
      <span>
        <i className="mo-bar-key" />
        {pool ? '净申赎（亿元）' : '份额增减（亿份）'}
      </span>
      <span>
        <i className="mo-line-key" />
        上证指数（点）
      </span>
    </div>
  );
}
function PoolReadout({ latest }: { latest: Snapshot['flow'][number] }) {
  const direction =
    latest.net === null
      ? '当日数据待齐'
      : latest.net > 0
        ? '整体净申购'
        : latest.net < 0
          ? '整体净赎回'
          : '整体净申赎持平';
  return (
    <div className="mo-readout">
      <div className="mo-caption">{poolLabel} · 8 只 · 估算</div>
      <div className="mo-direction">{direction}</div>
      <div className="mo-number" data-testid="flow-number">
        {fmt(latest.net === null ? null : Math.abs(latest.net) / 1e8)}
        <small>亿元</small>
      </div>
      <div className="mo-change">
        {latest.net === null
          ? '净额已就绪 ' + latest.valid + ' / 8 只'
          : latest.pct === null
            ? '上日规模待齐'
            : '占上日样本规模 ' + fmt(Math.abs(latest.pct)) + '%'}
      </div>
    </div>
  );
}
function FundHistory({
  s,
  fund,
  choose,
  onDay,
  day,
}: {
  s: Snapshot;
  fund: string;
  choose: (fund: string) => void;
  onDay: (day: string) => void;
  day: string;
}) {
  return (
    <>
      <div className="mo-tools">
        <SelectField
          menuClassName="mo-select-menu"
          label="观察基金"
          value={fund}
          onChange={choose}
          options={Object.entries(names).map(([value, label]) => ({
            value,
            label,
            caption: value,
          }))}
        />
        <button className="text-link" onClick={() => onDay(day)}>
          返回份额明细
        </button>
      </div>
      <Legend pool={false} />
      <FlowChart days={s.flow} fund={fund} onDay={onDay} />
      <div className="mo-table-scroll">
        <table>
          <thead>
            <tr>
              {['交易日', '总份额（亿份）', '增减（亿份）', '日增幅'].map((l) => (
                <th key={l}>{l}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...s.flow].reverse().map((d) => (
              <tr key={d.day}>
                <td>{d.day}</td>
                <td>{fmt(yi(d.members[fund]?.shares))}</td>
                <td>{signed(yi(d.members[fund]?.change))}</td>
                <td>{d.members[fund]?.pct != null ? signed(d.members[fund]!.pct) + '%' : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
function dayReference(s: Snapshot, day: string) {
  return reference(
    s,
    '国家队观察 · ' + day + ' · 8 只 ETF',
    {
      范围: Object.keys(names),
      数据日: day,
      单位: '份额为份、金额为元、占比为百分比',
      当日: s.flow.find((row) => row.day === day),
      口径: '8 只基金全体持有人的估算净申赎，按上一交易日样本规模计算占比',
    },
    [ids.flow, ids.calendar, ids.index],
  );
}
export function EtfCard({ s, ask }: { s: Snapshot; ask: Ask }) {
  const latest = s.flow.at(-1)!;
  const [fund, choose] = useState(s.broad[0]),
    [modal, show] = useState(''),
    [day, setDay] = useState(latest.day);
  function openDay(d: string) {
    setDay(d);
    show('每日份额明细');
  }
  const selectFund = (code: string) => {
    choose(code);
    show('单只 ETF 份额');
  };
  const follow = (day: string, question = '') => ask(question, dayReference(s, day));
  return (
    <section className="mo-card mo-etf">
      <div className="mo-heading">
        <h2>国家队观察</h2>
        <time>{latest.day}</time>
      </div>
      <div className="mo-feature-body">
        <PoolReadout latest={latest} />
        <div className="mo-plot">
          <Legend pool />
          <FlowChart days={s.flow} fund="pool" onDay={follow} />
        </div>
      </div>
      <div className="mo-card-foot">
        <div>
          <button className="text-link" onClick={() => openDay(latest.day)}>
            份额明细
          </button>
          <button className="text-link" onClick={() => show('持仓披露')}>
            持仓披露
          </button>
        </div>
        <button
          className="text-link"
          onClick={() => follow(latest.day, '哪些 ETF 对当日整体净申赎贡献最大？')}
        >
          追问这次变化 <ArrowUpRight />
        </button>
      </div>
      <ObservationDialog title={modal || '每日份额明细'} open={!!modal} close={() => show('')}>
        {modal === '每日份额明细' && (
          <FlowDetail s={s} day={day} setDay={setDay} pick={selectFund} />
        )}
        {modal === '持仓披露' && (
          <Holdings
            s={s}
            initial={fund}
            ask={(q, source) => {
              show('');
              ask(q, source);
            }}
          />
        )}
        {modal === '单只 ETF 份额' && (
          <FundHistory s={s} fund={fund} choose={choose} onDay={openDay} day={day} />
        )}
      </ObservationDialog>
    </section>
  );
}
