import type { EChartsType } from 'echarts/core';

export function connectChartSelection(
  chart: EChartsType,
  count: number,
  current: () => number,
  select: (index: number) => void,
) {
  const el = chart.getDom();
  chart.on('click', (event) => {
    if (typeof event.dataIndex === 'number') select(event.dataIndex);
  });
  chart.getZr().on('click', (event) => {
    const point = [event.offsetX, event.offsetY];
    if (event.target || !chart.containPixel({ gridIndex: 0 }, point)) return;
    const axis = (chart.getOption().xAxis as { type?: string }[] | undefined)?.[0];
    if (axis?.type !== 'category') return;
    const index = chart.convertFromPixel({ xAxisIndex: 0 }, point[0]);
    if (Number.isInteger(index) && index >= 0 && index < count) select(index);
  });
  const keydown = (event: KeyboardEvent) => {
    if (!count) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      select(current());
      return;
    }
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const index = Math.max(0, Math.min(count - 1, current() + step));
    chart.dispatchAction({ type: 'showTip', seriesIndex: 0, dataIndex: index });
  };
  el.addEventListener('keydown', keydown);
  return () => el.removeEventListener('keydown', keydown);
}
