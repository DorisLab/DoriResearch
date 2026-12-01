import { TableBlock } from '../../ui/DataView';
import { flowSources, marketCite } from './marketDataView';
import { useState } from 'react';
import { SelectField } from '../../ui/SelectField';
import { fmt, ids, names, signed, yi, type Snapshot } from './data';
import type { Ask } from './EtfCard';
import { TradingDayPicker } from './TradingDayPicker';

interface DayDetailProps {
  ask: Ask;
  s: Snapshot;
  day: string;
  setDay: (v: string) => void;
  historyId: string;
  pick: (v: string) => void;
}
export function FlowDetail({ s, day, setDay, historyId, pick, ask }: DayDetailProps) {
  const d = s.flow.find((p) => p.day === day)!;
  return (
    <div className="mo-etf-detail">
      <TableBlock
        label="每日份额明细"
        context={day}
        tools={<TradingDayPicker days={s.flow.map((r) => r.day)} value={day} onChange={setDay} />}
        cite={marketCite(s, ask, '观察池份额明细 · ' + day, flowSources)}
      >
        <table>
          <thead>
            <tr>
              <th>基金</th>
              <th>
                份额增减
                <br />
                亿份
              </th>
              <th>较上日</th>
              <th>
                估算净申赎
                <br />
                亿元
              </th>
            </tr>
          </thead>
          <tbody>
            {Object.keys(names).map((code) => {
              const r = d.members[code];
              return (
                <tr key={code}>
                  <td>
                    <div className="mo-fund-cell">
                      <a
                        href={'#' + historyId + '-' + code}
                        onClick={(event) => {
                          event.preventDefault();
                          pick(code);
                        }}
                      >
                        {names[code]}
                      </a>
                      <small>{code}</small>
                    </div>
                  </td>
                  <td>{signed(yi(r?.change))}</td>
                  <td>{r?.pct != null ? signed(r.pct) + '%' : '—'}</td>
                  <td>{signed(yi(r?.amount))}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={3}>观察池合计</th>
              <td>{signed(yi(d.net))}</td>
            </tr>
          </tfoot>
        </table>
      </TableBlock>
      <ul className="mo-detail-notes">
        <li>
          观察池共 8 只，完整净额覆盖 {d.valid}/8 只。7 只宽基 ETF 的估算净额小计为{' '}
          {s.broad.every((k) => d.members[k]?.amount != null)
            ? signed(yi(s.broad.reduce((a, k) => a + d.members[k]!.amount!, 0))) + ' 亿元'
            : '待齐'}
          ，另含金融 ETF。
        </li>
        <li>
          单只基金按上一交易日总份额计算增幅。整体净额为各基金可比份额变化按当日原始价格估算的金额之和；整体占比的分母为{' '}
          {d.previous} 各基金总份额乘收盘价的合计（{fmt(yi(d.previousValue))}{' '}
          亿元）。这些申赎涵盖基金全体投资者，主体身份仅见定期披露。
        </li>
        <li>横线表示缺少可比数据。图中灰线为同日上证指数收盘点位。</li>
      </ul>
    </div>
  );
}
function HolderRows({ rows }: { rows: Snapshot['funds'][string] }) {
  return (
    <table className="mo-holdings-table">
      <thead>
        <tr>
          <th>
            <span>报告期</span> / <span>公告日</span>
          </th>
          <th>具名持有人</th>
          <th>亿份</th>
          <th>占比</th>
        </tr>
      </thead>
      <tbody>
        {!rows.length && (
          <tr>
            <td colSpan={4}>暂无该基金的持仓披露。</td>
          </tr>
        )}
        {[...rows].reverse().flatMap((r) =>
          r.holders.map((h) => (
            <tr key={r.period + h.id}>
              <td>
                {r.period}
                <small>{h.ann}</small>
              </td>
              <td>{h.name}</td>
              <td>{fmt(yi(h.shares))}</td>
              <td>{fmt(h.ratio)}%</td>
            </tr>
          )),
        )}
      </tbody>
    </table>
  );
}
export function Holdings({ s, initial, ask }: { s: Snapshot; initial: string; ask: Ask }) {
  const [code, choose] = useState(initial);
  const rows = s.funds[code] ?? [];
  const name = names[code] ?? code;
  const funds = [...new Set([initial, ...Object.keys(s.funds)])].map((value) => ({
    value,
    label: names[value] ?? value,
    caption: value,
  }));
  return (
    <div className="mo-etf-detail">
      <TableBlock
        label="持仓披露"
        context={name + ' · ' + code}
        cite={marketCite(s, ask, name + '持仓披露', [ids.reports])}
        tools={
          <SelectField
            menuClassName="mo-select-menu"
            label="披露基金"
            value={code}
            onChange={choose}
            options={funds}
          />
        }
      >
        <HolderRows rows={rows} />
      </TableBlock>
      {rows.length > 0 && (
        <ul className="mo-detail-notes">
          <li>表中为基金报告列明的具名期末持仓，占比按各报告期末上市份额计算。</li>
          <li>两次披露之间的主体交易未知。</li>
        </ul>
      )}
    </div>
  );
}
