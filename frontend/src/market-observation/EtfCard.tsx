import { useCallback, useId, useRef, useState, type RefObject } from 'react';
import { DataActions, TableBlock } from '../../ui/DataView';
import { ReadingTabPanel, ReadingTabs } from '../../ui/ReadingTabs';
import { flowSources, flowView, marketCite } from './marketDataView';
import { SelectField } from '../../ui/SelectField';
import { FlowChart } from './FlowChart';
import { FlowDetail, Holdings } from './Detail';
import { ObservationDialog, ObservationHeader } from './Controls';
import { TextButton } from '../../ui/TextButton';
import { fmt, names, signed, yi, type Ref, type Snapshot } from './data';
export type Ask = (question: string, ref: Ref) => void;
const detailTabs = [
  { id: '每日份额', label: '每日份额' },
  { id: '持仓披露', label: '持仓披露' },
] as const;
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
    latest.net === null ? 'pending' : latest.net > 0 ? 'up' : latest.net < 0 ? 'down' : 'flat';
  const labels = {
    up: '整体净申购',
    down: '整体净赎回',
    flat: '整体净申赎持平',
    pending: '当日数据待齐',
  };
  return (
    <div className="mo-readout" data-direction={direction}>
      <time dateTime={latest.day}>{latest.day}</time>
      <div className="mo-readout-value">
        <div className="mo-direction">{labels[direction]}</div>
        <div className="mo-number" data-testid="flow-number">
          {fmt(latest.net === null ? null : Math.abs(latest.net) / 1e8)}
          <small>亿元</small>
        </div>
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
function FundHistoryTable({
  days,
  fund,
  selectedDay,
  table,
}: {
  days: Snapshot['flow'];
  fund: string;
  selectedDay?: string;
  table: RefObject<HTMLTableElement | null>;
}) {
  return (
    <div className="mo-table-scroll">
      <table className="mo-fund-history-table" ref={table}>
        <thead>
          <tr>
            {['交易日', '总份额（亿份）', '增减（亿份）', '日增幅'].map((l) => (
              <th key={l}>{l}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...days].reverse().map((d) => (
            <tr
              key={d.day}
              data-trading-day={d.day}
              aria-current={d.day === selectedDay || undefined}
            >
              <td>{d.day}</td>
              <td>{fmt(yi(d.members[fund]?.shares))}</td>
              <td>{signed(yi(d.members[fund]?.change))}</td>
              <td>{d.members[fund]?.pct != null ? signed(d.members[fund]!.pct) + '%' : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function FundHistory({
  s,
  fund,
  choose,
  ask,
  back,
  id,
}: {
  s: Snapshot;
  fund: string;
  ask: Ask;
  choose: (fund: string) => void;
  back: () => void;
  id: string;
}) {
  const focusHistory = useCallback((el: HTMLDivElement | null) => {
    el?.focus({ preventScroll: true });
  }, []);
  const table = useRef<HTMLTableElement>(null);
  const [selectedDay, setSelectedDay] = useState<string>();

  function revealDay(day: string) {
    setSelectedDay(day);
    table.current
      ?.querySelector(`[data-trading-day="${day}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  return (
    <div id={id} tabIndex={-1} ref={focusHistory}>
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
        <TextButton onClick={back}>返回份额明细</TextButton>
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
      <FlowChart days={s.flow} fund={fund} onDay={revealDay} />
      <TableBlock
        label="基金份额明细"
        context={names[fund] + ' · ' + fund}
        cite={marketCite(s, ask, names[fund] + '份额明细', flowSources)}
      >
        <FundHistoryTable days={s.flow} fund={fund} selectedDay={selectedDay} table={table} />
      </TableBlock>
    </div>
  );
}
function PoolHeader({ s, ask, open }: { s: Snapshot; ask: Ask; open: () => void }) {
  const day = s.flow.at(-1)!.day;
  return (
    <ObservationHeader title="国家队观察（汇金披露相关 ETF）" action="查看明细" open={open}>
      <DataActions
        chart
        label="国家队观察"
        read={() => flowView(s, 'pool')}
        cite={marketCite(s, ask, '国家队观察 · ' + day, flowSources, s.flow[0].day + ' 至 ' + day)}
      />
    </ObservationHeader>
  );
}
export function EtfCard({ s, ask }: { s: Snapshot; ask: Ask }) {
  const card = useRef<HTMLElement>(null);
  const historyId = useId();
  const panelId = historyId + '-panel';
  const latest = s.flow.at(-1)!;
  const [fund, choose] = useState(s.broad[0]),
    [modal, show] = useState<'' | '每日份额' | '持仓披露' | '单只 ETF 份额'>(''),
    [day, setDay] = useState(latest.day);
  function openDay(d: string) {
    setDay(d);
    show('每日份额');
  }
  const selectFund = (code: string) => {
    choose(code);
    show('单只 ETF 份额');
  };
  const citeDetail: Ask = (q, ref) => {
    show('');
    ask(q, ref);
  };
  const tab = modal === '每日份额' || modal === '持仓披露' ? modal : null;
  return (
    <section ref={card} className="mo-card mo-etf">
      <PoolHeader s={s} ask={ask} open={() => openDay(latest.day)} />
      <div className="mo-feature-body">
        <PoolReadout latest={latest} />
        <div className="mo-plot">
          <Legend pool />
          <FlowChart days={s.flow} fund="pool" onDay={openDay} />
        </div>
      </div>
      <ObservationDialog
        title={modal === '单只 ETF 份额' ? modal : '国家队观察明细'}
        open={!!modal}
        close={() => show('')}
        widthOf={card}
        navigation={
          tab && (
            <ReadingTabs
              label="国家队观察明细"
              panelId={panelId}
              items={detailTabs}
              value={tab}
              onChange={show}
            />
          )
        }
        contentKey={modal}
      >
        {tab && (
          <ReadingTabPanel id={panelId} value={tab}>
            {tab === '每日份额' ? (
              <FlowDetail
                ask={citeDetail}
                s={s}
                day={day}
                setDay={setDay}
                historyId={historyId}
                pick={selectFund}
              />
            ) : (
              <Holdings s={s} initial={fund} ask={citeDetail} />
            )}
          </ReadingTabPanel>
        )}
        {modal === '单只 ETF 份额' && (
          <FundHistory
            id={historyId + '-' + fund}
            ask={citeDetail}
            s={s}
            fund={fund}
            choose={choose}
            back={() => show('每日份额')}
          />
        )}
      </ObservationDialog>
    </section>
  );
}
