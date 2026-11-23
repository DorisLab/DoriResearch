import { useEffect, useRef, useState } from 'react';
import * as echarts from 'echarts';
import { connectChartView, type ChartView } from './chartView';
import { chartHeading } from './contentChartOption';
import { chartReflow, loadChartContent } from './contentChartLifecycle';
import { connectChartSelection } from './chartSelection';
import { chartReference } from './chartReference';
import type { Source } from './ContentBlock';

function useContentChart({ spec: value, host, reference, ...source }: Source & { spec: unknown }) {
  const element = useRef<HTMLDivElement>(null);
  const rows = useRef<Record<string, unknown>[]>([]);
  const view = useRef<ChartView>({ index: 0, zoom: [0, 100], hidden: [] });
  const [error, setError] = useState('');
  useEffect(() => {
    const target = element.current;
    if (!target) return;
    let current = true;
    setError('');
    const chart = echarts.init(target, undefined, { renderer: 'svg' });
    let disconnect: (() => void) | undefined;
    let prepared: echarts.EChartsOption | undefined;
    const reflow = chartReflow(chart, target);
    const appearance = () => {
      if (!prepared) return;
      try {
        reflow(prepared);
      } catch (reason) {
        setError(String(reason));
      }
    };
    const observer = new ResizeObserver(appearance);
    observer.observe(target);
    void (async () => {
      const content = await loadChartContent({ spec: value, host, reference, value: source.value });
      if (!current) return;
      prepared = content.option;
      rows.current = content.rows;
      appearance();
      connectChartView(
        chart,
        view,
        `${reference.id}:${reference.version}:${source.value}`,
        Math.max(1, content.rows.length),
      );
      const heading = chartHeading(content.option);
      disconnect = connectChartSelection(
        chart,
        content.rows.length,
        () => view.current.index,
        (index) => {
          view.current.index = index;
          host.reference(
            chartReference(
              { ...reference, title: heading?.text || source.title || '研究图表' },
              source.value,
              rows.current,
              view.current,
            ),
          );
        },
      );
    })().catch((reason: unknown) => {
      if (current) setError(String(reason));
    });
    window.addEventListener('research-appearance', appearance);
    return () => {
      current = false;
      disconnect?.();
      observer.disconnect();
      chart.dispose();
      window.removeEventListener('research-appearance', appearance);
    };
  }, [value, host, reference, source.value, source.title]);
  return { element, error };
}

export function ContentChart(props: Source & { spec: unknown }) {
  const { element, error } = useContentChart(props);
  const spec = (props.spec ?? {}) as { option?: echarts.EChartsOption };
  const heading = chartHeading(spec.option ?? (spec as echarts.EChartsOption));
  return (
    <div className="content-chart chart-block">
      {error && <p role="alert">图表未能显示：{error}</p>}
      <div className="content-chart-header">
        {heading && (
          <div className="content-chart-heading">
            <strong>{heading.text}</strong>
            {heading.subtext && <p>{heading.subtext}</p>}
          </div>
        )}
      </div>
      <div
        ref={element}
        className="content-chart-canvas chart-canvas"
        tabIndex={0}
        role="button"
        title="左右方向键选择数据点，回车引用"
        aria-label={heading?.text || '交互研究图表'}
      />
    </div>
  );
}
