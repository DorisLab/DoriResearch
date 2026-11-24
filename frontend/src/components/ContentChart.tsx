import { useEffect, useRef, useState } from 'react';
import * as echarts from 'echarts';
import { connectChartView, type ChartView } from './chartView';
import { chartHeading } from './contentChartOption';
import { chartReflow, loadChartContent } from './contentChartLifecycle';
import { chartDataView } from './chartDataView';
import { DataActions } from '../../ui/DataView';
import { dataReference } from './chartReference';
import type { Source } from './ContentBlock';

function useContentChart({ spec: value, host, reference, ...source }: Source & { spec: unknown }) {
  const element = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const view = useRef<ChartView>({ index: 0, zoom: [0, 100], hidden: [] });
  const [error, setError] = useState('');
  useEffect(() => {
    const target = element.current;
    if (!target) return;
    let current = true;
    setReady(false);
    setError('');
    const chart = echarts.init(target, undefined, { renderer: 'svg' });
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
      appearance();
      connectChartView(
        chart,
        view,
        `${reference.id}:${reference.version}:${source.value}`,
        Math.max(1, content.rows.length),
      );
      setReady(true);
    })().catch((reason: unknown) => {
      if (current) setError(String(reason));
    });
    window.addEventListener('research-appearance', appearance);
    return () => {
      current = false;
      observer.disconnect();
      chart.dispose();
      window.removeEventListener('research-appearance', appearance);
    };
  }, [value, host, reference, source.value, source.title]);
  return { element, error, ready, view };
}

export function ContentChart(props: Source & { spec: unknown }) {
  const { element, error, ready, view } = useContentChart(props);
  const spec = props.spec as { option?: echarts.EChartsOption };
  const heading = chartHeading(spec.option ?? (spec as echarts.EChartsOption));
  const label = heading?.text || '研究图表';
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
        <DataActions
          chart
          disabled={!ready || !!error}
          label={label}
          read={() => chartDataView(element.current!)}
          cite={(data) =>
            props.host.reference(
              dataReference(
                { ...props.reference, title: heading?.text || props.title || '研究图表' },
                'chart:' + (JSON.parse(props.value).src ?? props.locator ?? 'inline'),
                data,
                view.current,
              ),
            )
          }
        />
      </div>
      <div
        ref={element}
        className="content-chart-canvas chart-canvas"
        tabIndex={0}
        role="img"
        aria-label={label}
      />
    </div>
  );
}
