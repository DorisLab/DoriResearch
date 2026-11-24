import { useState } from 'react';
import { DataActions, TableBlock } from '../../ui/DataView';
import { flowSources, flowView, marketCite } from './marketDataView';
import { SelectField } from '../../ui/SelectField';
import { FlowChart } from './FlowChart';
import { FlowDetail, Holdings } from './Detail';
import { ObservationDialog } from './Controls';
import { fmt, names, signed, yi, type Ref, type Snapshot } from './data';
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
  ask,
  onDay,
  day,
}: {
  s: Snapshot;
  fund: string;
  ask: Ask;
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
      <div className="data-toolbar">
        <Legend pool={false} />
        <DataActions
          chart
          label="单只 ETF 份额"
          read={() => flowView(s, fund)}
          cite={marketCite(
            s,
            ask,
            names[fund],
            flowSources,
            s.flow[0].day + ' 至 ' + s.flow.at(-1)!.day,
          )}
        />
      </div>
      <FlowChart days={s.flow} fund={fund} onDay={onDay} />
      <TableBlock
        label="基金份额明细"
        context={names[fund] + ' · ' + fund}
        cite={marketCite(s, ask, names[fund] + '份额明细', flowSources)}
      >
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
      </TableBlock>
    </>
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
  const citeDetail: Ask = (q, ref) => {
    show('');
    ask(q, ref);
  };
  return (
    <section className="mo-card mo-etf">
      <div className="mo-heading">
        <h2>国家队观察</h2>
        <div className="data-toolbar">
          <time>{latest.day}</time>
          <DataActions
            chart
            label="国家队观察"
            read={() => flowView(s, 'pool')}
            cite={marketCite(
              s,
              ask,
              '国家队观察 · ' + latest.day,
              flowSources,
              s.flow[0].day + ' 至 ' + latest.day,
            )}
          />
        </div>
      </div>
      <div className="mo-feature-body">
        <PoolReadout latest={latest} />
        <div className="mo-plot">
          <Legend pool />
          <FlowChart days={s.flow} fund="pool" onDay={openDay} />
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
      </div>
      <ObservationDialog title={modal || '每日份额明细'} open={!!modal} close={() => show('')}>
        {modal === '每日份额明细' && (
          <FlowDetail ask={citeDetail} s={s} day={day} setDay={setDay} pick={selectFund} />
        )}
        {modal === '持仓披露' && <Holdings s={s} initial={fund} ask={citeDetail} />}
        {modal === '单只 ETF 份额' && (
          <FundHistory
            ask={citeDetail}
            s={s}
            fund={fund}
            choose={choose}
            onDay={openDay}
            day={day}
          />
        )}
      </ObservationDialog>
    </section>
  );
}
