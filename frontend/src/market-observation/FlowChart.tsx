import { useEffect, useEffectEvent, useRef } from 'react';
import { init, use as registerCharts } from 'echarts/core';
import { BarChart, LineChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import { connectChartSelection } from '../components/chartSelection';
import { chartAppearance } from '../components/chartAppearance';
import { fmt, md, signed, yi, type Day } from './data';
registerCharts([BarChart, LineChart, GridComponent, TooltipComponent, SVGRenderer]);

function axes(
  days: Day[],
  color: (name: string) => string,
  axisLabel: ReturnType<typeof chartAppearance>['xAxis']['axisLabel'],
) {
  const axis = {
    axisTick: { show: false },
    axisLine: { show: false },
    axisLabel,
  };
  return {
    xAxis: {
      ...axis,
      type: 'category',
      data: days.map((d) => md(d.day)),
      axisLabel: {
        ...axis.axisLabel,
        showMinLabel: true,
        showMaxLabel: true,
        hideOverlap: true,
      },
    },
    yAxis: [
      {
        ...axis,
        type: 'value',
        splitNumber: 3,
        splitLine: { lineStyle: { color: color('--border'), type: 'dashed' } },
      },
      { ...axis, type: 'value', scale: true, splitNumber: 3, splitLine: { show: false } },
    ],
  };
}
function flowOption(days: Day[], fund: string, compact: boolean) {
  const pool = fund === 'pool';
  const amount = days.map((d) => yi(pool ? d.net : d.members[fund]?.change));
  const title = pool ? '估算净申赎' : '份额变化',
    unit = pool ? '亿元' : '亿份';

  const css = getComputedStyle(document.documentElement);
  const color = (name: string) => css.getPropertyValue(name).trim();
  const indexed = days.map((d) => d.index);
  const theme = chartAppearance(compact);
  return {
    ...theme,
    legend: { show: false },
    dataZoom: [],
    animation: false,
    grid: { left: 4, right: 4, top: 10, bottom: 0, containLabel: true },
    ...axes(days, color, theme.xAxis.axisLabel),
    tooltip: {
      ...(theme.tooltip as Record<string, unknown>),
      trigger: 'axis',
      confine: true,
      renderMode: 'richText',
      formatter: (params: unknown) => {
        const i = (params as { dataIndex: number }[])[0]?.dataIndex;
        if (i === undefined) return '';
        return [
          days[i].day,
          title + '  ' + signed(amount[i]) + ' ' + unit,
          '上证指数  ' + fmt(indexed[i]) + ' 点',
        ].join('\n');
      },
    },
    series: [
      {
        type: 'bar',
        name: title,
        barMaxWidth: 18,
        data: amount.map((v) => ({
          value: v,
          itemStyle: { color: color(!v ? '--muted' : v > 0 ? '--danger' : '--success') },
        })),
      },
      {
        type: 'line',
        yAxisIndex: 1,
        name: '上证指数',
        showSymbol: false,
        connectNulls: false,
        data: indexed,
        lineStyle: { color: color('--subtle'), width: 2 },
        itemStyle: { color: color('--subtle') },
      },
    ],
  };
}
export function FlowChart({
  days,
  fund,
  onDay,
}: {
  days: Day[];
  fund: string;
  onDay: (day: string) => void;
}) {
  const node = useRef<HTMLDivElement>(null);
  const selectDay = useEffectEvent(onDay);
  useEffect(() => {
    const el = node.current!;
    const chart = init(el, undefined, { renderer: 'svg' });
    const refresh = () => chart.setOption(flowOption(days, fund, el.clientWidth < 500), true);
    refresh();
    let index = days.length - 1;
    chart.on('updateAxisPointer', (event: unknown) => {
      const value = (event as { axesInfo?: { value: number }[] }).axesInfo?.[0]?.value;
      if (Number.isInteger(value)) index = value!;
    });
    const disconnect = connectChartSelection(
      chart,
      days.length,
      () => index,
      (i) => selectDay(days[i].day),
    );
    const resize = new ResizeObserver(() => {
      chart.resize();
      refresh();
    });
    resize.observe(el);
    const theme = new MutationObserver(refresh);
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'style'],
    });
    return () => {
      resize.disconnect();
      theme.disconnect();
      disconnect();
      chart.dispose();
    };
  }, [days, fund]);
  return (
    <div
      className="mo-flow-chart"
      role="button"
      tabIndex={0}
      aria-description={
        fund === 'pool'
          ? '左右方向键选择交易日，回车查看份额明细'
          : '左右方向键选择交易日，回车定位到表格同日记录'
      }
      aria-label={(fund === 'pool' ? '每日估算净申赎' : '每日基金份额变化') + '及同期上证指数'}
      ref={node}
    />
  );
}
