import { useEffect, useMemo, useRef, useState } from 'react';
import { init, use as registerCharts } from 'echarts/core';
import { CandlestickChart, LineChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import { chartAppearance } from '../components/chartAppearance';
import { DataActions } from '../../ui/DataView';
import { ObservationDialog, observeChartAppearance, Segments } from './Controls';
import type { Ask } from './EtfCard';
import { fmt, quotePriceDigits, type Snapshot } from './data';
import { marketCite } from './marketDataView';
import {
  quoteSeries,
  quoteTooltip,
  trendFields,
  trendKind,
  trendLabels,
  type Quote,
} from './quoteTrendSeries';

registerCharts([CandlestickChart, LineChart, GridComponent, TooltipComponent, SVGRenderer]);

function TrendChart({ points, quote }: { points: Quote['history']; quote: Quote }) {
  const canvas = useRef<HTMLDivElement>(null);
  const kind = trendKind(quote, points);
  const unit = quote.unit === '点' ? '' : quote.unit;
  const digits = quotePriceDigits(quote.unit);
  const reading = trendFields(kind).at(-1)!.label;
  useEffect(() => {
    const node = canvas.current!;
    const chart = init(node, undefined, { renderer: 'svg' });
    const draw = () => {
      const theme = chartAppearance(node.clientWidth < 500);
      chart.setOption({
        animation: false,
        textStyle: theme.textStyle,
        grid: { containLabel: true, left: 4, right: 8, top: 15, bottom: 4 },
        tooltip: {
          ...(theme.tooltip as object),
          trigger: 'axis',
          renderMode: 'html',
          confine: true,
          formatter: (items: { dataIndex: number }[]) => {
            const point = points[items[0]?.dataIndex];
            return point ? quoteTooltip(kind, point, unit, digits) : '';
          },
        },
        xAxis: {
          ...(theme.xAxis as object),
          axisLabel: {
            ...theme.xAxis.axisLabel,
            showMinLabel: true,
            showMaxLabel: true,
            hideOverlap: true,
          },
          type: 'category',
          boundaryGap: kind === 'candles',
          data: points.map((p) => p.date.slice(5)),
          axisTick: { show: false },
        },
        yAxis: { ...(theme.yAxis as object), type: 'value', scale: true, splitNumber: 4 },
        series: [{ name: quote.name, ...quoteSeries(kind, points, getComputedStyle(node)) }],
      });
    };
    return observeChartAppearance(node, chart, draw);
  }, [points, quote, kind, unit, digits]);
  return (
    <div
      ref={canvas}
      className="mo-trend-line"
      role="img"
      aria-label={
        quote.name.replace(/收益率$/, '') + trendLabels[kind] + (unit ? '（' + unit + '）' : '')
      }
      aria-description={`${quote.date}，${reading} ${fmt(quote.price, digits)}${unit}`}
    />
  );
}

export function QuoteTrend({
  s,
  quote,
  ask,
  close,
}: {
  s: Snapshot;
  quote: Quote;
  ask: Ask;
  close(): void;
}) {
  const [period, setPeriod] = useState('20 日');
  const points = useMemo(() => quote.history.slice(-parseInt(period)), [quote, period]);
  const kind = trendKind(quote, points);
  const fields = trendFields(kind);
  const range = points.length ? points[0].date + ' 至 ' + points[points.length - 1].date : '';
  const title = quote.name + ' · 近 ' + period + '走势';
  return (
    <ObservationDialog open title={quote.name + '走势'} close={close}>
      <div className="data-toolbar mo-trend-tools">
        <Segments
          label="走势区间"
          values={['5 日', '20 日']}
          selected={period}
          change={setPeriod}
        />
        <DataActions
          chart
          label={title}
          disabled={!points.length}
          read={() => ({
            columns: ['交易日', ...fields.map(({ label }) => label + '（' + quote.unit + '）')],
            rows: points.map((p) => [
              p.date,
              ...fields.map(({ key }) => fmt(p[key], quotePriceDigits(quote.unit))),
            ]),
            context: quote.name + ' · ' + range,
          })}
          cite={(view) => {
            marketCite(s, ask, title, [quote.source], range)(view);
            close();
          }}
        />
      </div>
      {points.length ? <TrendChart points={points} quote={quote} /> : <p>暂无历史行情</p>}
    </ObservationDialog>
  );
}
