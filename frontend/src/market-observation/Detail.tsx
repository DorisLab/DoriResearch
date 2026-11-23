import { useState } from 'react';
import { SelectField } from '../../ui/SelectField';
import { fmt, ids, md, names, reference, signed, yi, type Snapshot } from './data';
import type { Ask } from './EtfCard';
import { Segments } from './Controls';
export function FlowDetail({
  s,
  day,
  setDay,
  pick,
}: {
  s: Snapshot;
  day: string;
  setDay: (v: string) => void;
  pick: (v: string) => void;
}) {
  const d = s.flow.find((p) => p.day === day)!;
  return (
    <>
      <div className="mo-tools">
        <SelectField
          label="观察交易日"
          value={day}
          onChange={setDay}
          options={[...s.flow].reverse().map((r) => ({ value: r.day, label: r.day }))}
        />
      </div>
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
                  <button className="text-link" onClick={() => pick(code)}>
                    {names[code]}
                  </button>
                  <small>{code}</small>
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
      <p>
        观察池共 8 只，完整净额覆盖 {d.valid}/8 只。7 只宽基 ETF 的估算净额小计为{' '}
        {s.broad.every((k) => d.members[k]?.amount != null)
          ? signed(yi(s.broad.reduce((a, k) => a + d.members[k]!.amount!, 0))) + ' 亿元'
          : '待齐'}
        ，另含金融 ETF。
      </p>
      <p>
        单只基金按上一交易日总份额计算增幅。整体净额为各基金可比份额变化按当日原始价格估算的金额之和；整体占比的分母为{' '}
        {d.previous} 各基金总份额乘收盘价的合计（{fmt(yi(d.previousValue))}{' '}
        亿元）。这些申赎涵盖基金全体投资者，主体身份仅见定期披露。
      </p>
      <p>横线表示缺少可比数据。图中灰线为同日上证指数收盘点位。</p>
    </>
  );
}
function HolderRows({ rows }: { rows: Snapshot['funds'][string] }) {
  return (
    <table>
      <thead>
        <tr>
          <th>报告期 / 公告日</th>
          <th>具名持有人</th>
          <th>亿份</th>
          <th>占比</th>
        </tr>
      </thead>
      <tbody>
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
  const [code, choose] = useState(initial === 'pool' ? s.broad[0] : initial),
    [tab, setTab] = useState('ETF 报告');
  const rows = s.funds[code] ?? [],
    e = s.equity;
  return (
    <>
      <div className="mo-tools">
        <Segments
          label="披露范围"
          values={['ETF 报告', 'A 股股东']}
          selected={tab}
          change={setTab}
        />
        {tab === 'ETF 报告' && (
          <SelectField
            label="披露基金"
            value={code}
            onChange={choose}
            options={Object.keys(s.funds).map((k) => ({ value: k, label: names[k] ?? k }))}
          />
        )}
      </div>
      {tab === 'ETF 报告' ? (
        <>
          <HolderRows rows={rows} />
          <p>报告期末的具名持仓。两次披露之间的主体交易未知。</p>
          {rows.length > 0 && (
            <button
              className="text-link"
              onClick={() =>
                ask(
                  '这只 ETF 最近两期披露的持仓有什么变化？',
                  reference(
                    s,
                    names[code] + ' · ' + rows.at(-1)!.period,
                    { 基金: code, 报告: rows.slice(-2) },
                    [ids.reports],
                  ),
                )
              }
            >
              引用持仓披露提问 ↗
            </button>
          )}
        </>
      ) : e.pairs ? (
        <>
          <p>
            {e.start} 至 {e.end}，{e.stocks} 只股票有两期可比记录。{e.pairs} 对记录中，{e.flat}{' '}
            对期末持股数相同。
          </p>
          <p>按股票、主体、披露原名和股东口径匹配。本期最晚公告日为 {e.ann}。</p>
          <button
            className="text-link"
            onClick={() =>
              ask(
                '哪些股票在两期报告中的持股数发生了变化？',
                reference(s, 'A 股国家队持股披露 · ' + e.end, e, [ids.stock]),
              )
            }
          >
            引用两期对比提问 ↗
          </button>
        </>
      ) : (
        <p>暂无两期可比披露。</p>
      )}
    </>
  );
}
export function MarketTable({ s }: { s: Snapshot }) {
  return (
    <table>
      <thead>
        <tr>
          <th>市场</th>
          <th>收盘</th>
          <th>变动</th>
          <th>数据日</th>
        </tr>
      </thead>
      <tbody>
        {s.quotes.map((q) => (
          <tr key={q.code}>
            <td>{q.name}</td>
            <td>
              {fmt(q.price)}
              <small>{q.unit}</small>
            </td>
            <td>
              {signed(q.change)} {q.deltaUnit}
            </td>
            <td>{md(q.date)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
