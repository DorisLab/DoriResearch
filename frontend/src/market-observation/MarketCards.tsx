import { useEffect, useRef, useState } from 'react';
import { init, use as registerCharts } from 'echarts/core';
import { BarChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import { chartAppearance } from '../components/chartAppearance';
import { DataActions, TableBlock } from '../../ui/DataView';
import { marketCite } from './marketDataView';
import {
  marketTooltip,
  observeChartAppearance,
  ObservationDialog,
  ObservationHeader,
  Segments,
} from './Controls';
import { changeDirection, fmt, ids, signed, sum, turnoverTitle, type Snapshot } from './data';
import type { Ask } from './EtfCard';

registerCharts([BarChart, GridComponent, LegendComponent, TooltipComponent, SVGRenderer]);

const markets = ['沪市', '深市', '京市'];
const marketColors = ['--accent', '--link', '--muted'];
const periods = ['1 日', '5 日', '20 日'];
const topCount = 6;
const bottomCount = 3;
const keyOf = (period: string) => String(parseInt(period));
type IndustryRow = Snapshot['industry']['rows'][number];
type TurnoverField = 'amount' | 'volume';

function turnoverTooltip(
  row: Snapshot['volume'][number] | undefined,
  field: TurnoverField,
  unit: string,
) {
  if (!row) return '';
  const values = [sum(row[field]), ...row[field]];
  return marketTooltip([
    [row.day, unit],
    ...['三市合计', ...markets].map((name, i) => [name, fmt(values[i])]),
  ]);
}

function TurnoverChart({
  rows,
  field,
  unit,
}: {
  rows: Snapshot['volume'];
  field: TurnoverField;
  unit: string;
}) {
  const canvas = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = canvas.current!;
    const chart = init(node, undefined, { renderer: 'svg' });
    const draw = () => {
      const theme = chartAppearance(node.clientWidth < 500);
      const styles = getComputedStyle(node);
      chart.setOption({
        animation: false,
        textStyle: theme.textStyle,
        legend: {
          ...theme.legend,
          top: 0,
          itemWidth: 12,
          itemHeight: 8,
          selectedMode: false,
        },
        grid: {
          containLabel: true,
          left: 4,
          right: 8,
          top: theme.textStyle.fontSize + 20,
          bottom: 8,
        },
        tooltip: {
          ...theme.tooltip,
          trigger: 'axis',
          renderMode: 'html',
          confine: true,
          formatter: (items: { dataIndex: number }[]) =>
            turnoverTooltip(rows[items[0]?.dataIndex], field, unit),
        },
        xAxis: {
          ...theme.xAxis,
          type: 'category',
          data: rows.map((row) => row.day.slice(5)),
          axisLabel: {
            ...theme.xAxis.axisLabel,
            showMinLabel: true,
            showMaxLabel: true,
            hideOverlap: true,
          },
        },
        yAxis: {
          ...theme.yAxis,
          type: 'value',
          splitNumber: 4,
          axisLabel: { ...theme.yAxis.axisLabel, formatter: (value: number) => fmt(value, 0) },
        },
        series: markets.map((name, i) => ({
          name,
          type: 'bar',
          stack: 'total',
          data: rows.map((row) => row[field][i]),
          itemStyle: { color: styles.getPropertyValue(marketColors[i]).trim() },
        })),
      });
    };
    return observeChartAppearance(node, chart, draw);
  }, [rows, field, unit]);
  return (
    <div
      ref={canvas}
      className="mo-trend-line mo-turnover-chart"
      role="img"
      aria-label={'沪深北分市场堆叠（' + unit + '）'}
    />
  );
}

export function TurnoverDetails({ s, ask, close }: { s: Snapshot; ask: Ask; close(): void }) {
  const [metric, select] = useState('成交额');
  const field = metric === '成交额' ? 'amount' : 'volume';
  const unit = field === 'amount' ? '亿元' : '万手';
  const rows = s.volume;
  const range = rows[0].day + ' 至 ' + rows.at(-1)!.day;

  return (
    <ObservationDialog title={turnoverTitle + '明细'} open close={close}>
      <TableBlock
        label={turnoverTitle + '明细'}
        tools={
          <Segments
            label="成交指标"
            values={['成交额', '成交量']}
            selected={metric}
            change={select}
          />
        }
        context={range + ' · ' + metric}
        cite={(view) => {
          close();
          marketCite(s, ask, '沪深北' + metric + '明细', [ids.volume, ids.calendar], range)(view);
        }}
      >
        <TurnoverChart rows={rows} field={field} unit={unit} />
        <table>
          <thead>
            <tr>
              <th>交易日</th>
              {['三市合计', ...markets].map((name) => (
                <th key={name}>
                  {name}（{unit}）
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...rows].reverse().map((row) => (
              <tr key={row.day}>
                <td>{row.day}</td>
                {[sum(row[field]), ...row[field]].map((value, i) => (
                  <td key={i}>{fmt(value)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </TableBlock>
    </ObservationDialog>
  );
}

function rankRows(rows: IndustryRow[], key: string) {
  return [...rows].sort((a, b) => b.actual[key] - a.actual[key] || a.code.localeCompare(b.code));
}

function rankExtremes(rows: IndustryRow[], key: string) {
  const rank = rankRows(rows, key);
  return [...rank.slice(0, topCount), ...rank.slice(Math.max(topCount, rank.length - bottomCount))];
}

function formatSectorReturn(value: number) {
  const magnitude = Math.abs(value);
  if (magnitude > 0 && magnitude < 0.005) return signed(value, 3);
  return signed(value, magnitude > 0 && magnitude < 0.05 ? 2 : 1);
}

function SectorPlot({
  period,
  shown,
  dates,
  selected,
}: {
  period: string;
  shown: IndustryRow[];
  dates: string;
  selected: boolean;
}) {
  const key = keyOf(period);
  const magnitude = Math.max(...shown.map((row) => Math.abs(row.actual[key])), 1);
  const step = 10 ** Math.floor(Math.log10(magnitude));
  const scale = Math.ceil(magnitude / step) * step;

  return (
    <section className="mo-sector-panel" data-selected={selected} aria-label={period + '行业排名'}>
      <div className="mo-sector-heading">
        <h3>{period}</h3>
        <span>{dates}</span>
      </div>
      <div className="mo-ranks">
        {shown.map((row, i) => {
          const value = row.actual[key];
          const direction = changeDirection(value);
          return (
            <div key={row.code} className={i === topCount ? 'mo-rank-break' : undefined}>
              <span>{row.name}</span>
              <span className="mo-track" aria-hidden="true">
                <i
                  data-direction={direction}
                  style={{
                    width: value ? Math.abs(value / scale) * 50 + '%' : '2px',
                    [value < 0 ? 'right' : 'left']: '50%',
                  }}
                />
              </span>
              <b className="mo-rank-value" data-direction={direction}>
                {formatSectorReturn(value)}%
              </b>
            </div>
          );
        })}
        <div className="mo-rank-scale" aria-hidden="true">
          <span className="mo-ticks">
            <span>−{scale}%</span>
            <span>0</span>
            <span>+{scale}%</span>
          </span>
        </div>
      </div>
    </section>
  );
}

type SectorTableProps = {
  industry: Snapshot['industry'];
  s: Snapshot;
  ask: Ask;
  close(): void;
};

function SectorTable({ industry, s, ask, close }: SectorTableProps) {
  const [sort, setSort] = useState('1 日');
  const [measure, setMeasure] = useState('涨跌幅');
  const relative = measure === '相对沪深 300';
  const range = periods
    .map((period) => period + ' ' + industry.start[keyOf(period)] + ' 至 ' + industry.end)
    .join(' · ');
  return (
    <ObservationDialog title="行业轮动完整排名" open close={close}>
      <TableBlock
        label="行业明细"
        tools={
          <Segments
            label="行业排名口径"
            values={['涨跌幅', '相对沪深 300']}
            selected={measure}
            change={setMeasure}
          />
        }
        context={measure + ' · 按 ' + sort + ' 降序 · ' + range}
        cite={(view) => {
          close();
          marketCite(
            s,
            ask,
            '行业轮动 · ' + measure,
            relative ? [ids.sw, ids.index, ids.calendar] : [ids.sw, ids.calendar],
            range,
          )(view);
        }}
      >
        <table className="mo-sector-table">
          <thead>
            <tr>
              <th>申万一级行业</th>
              {periods.map((period) => (
                <th key={period} aria-sort={period === sort ? 'descending' : 'none'}>
                  <button
                    className="mo-rank-sort"
                    type="button"
                    onClick={() => setSort(period)}
                    aria-label={'按 ' + period + '排序'}
                  >
                    {period}
                    {relative ? '（百分点）' : '（%）'}
                    {period === sort && <span aria-hidden="true"> ↓</span>}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rankRows(industry.rows, keyOf(sort)).map((row) => (
              <tr key={row.code}>
                <td>{row.name}</td>
                {periods.map((period) => {
                  const value = (relative ? row.excess : row.actual)[keyOf(period)];
                  return (
                    <td
                      key={period}
                      className="mo-rank-value"
                      data-direction={changeDirection(value)}
                    >
                      {signed(value)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </TableBlock>
    </ObservationDialog>
  );
}

export function SectorCard({ s, ask }: { s: Snapshot; ask: Ask }) {
  const [period, setPeriod] = useState('1 日');
  const [open, show] = useState(false);
  const card = useRef<HTMLElement>(null);
  const industry = s.industry;
  const panels = periods.map((period) => {
    const key = keyOf(period);
    const start = industry.start[key];
    return { period, key, start, shown: rankExtremes(industry.rows, key) };
  });
  const read = () => {
    const narrow = card.current?.querySelector<HTMLElement>('.mo-sector-switch')?.offsetHeight;
    const visible = narrow ? panels.filter((panel) => panel.period === period) : panels;
    return {
      columns: ['区间', '申万一级行业', '涨跌幅（%）'],
      rows: visible.flatMap((panel) =>
        panel.shown.map((row) => [
          panel.period,
          row.name,
          formatSectorReturn(row.actual[panel.key]),
        ]),
      ),
      context: visible
        .map((panel) => panel.period + ' ' + panel.start + ' 至 ' + industry.end)
        .join(' · '),
    };
  };
  return (
    <section className="mo-card" ref={card}>
      <ObservationHeader title="行业轮动" action="完整排名" open={() => show(true)}>
        <DataActions
          chart
          label="行业轮动"
          read={read}
          cite={marketCite(s, ask, '行业轮动', [ids.sw, ids.calendar])}
        />
      </ObservationHeader>
      <div className="mo-sector-switch">
        <Segments label="行业比较区间" values={periods} selected={period} change={setPeriod} />
      </div>
      <div className="mo-sector-panels">
        {panels.map((panel) => (
          <SectorPlot
            key={panel.period}
            period={panel.period}
            shown={panel.shown}
            dates={panel.start.slice(5) + ' 至 ' + industry.end.slice(5)}
            selected={panel.period === period}
          />
        ))}
      </div>
      {open && <SectorTable industry={industry} s={s} ask={ask} close={() => show(false)} />}
    </section>
  );
}
