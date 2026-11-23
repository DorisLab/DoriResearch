import { useEffect, useState } from 'react';
import { CaretLeft } from '@phosphor-icons/react/dist/csr/CaretLeft';
import { CaretRight } from '@phosphor-icons/react/dist/csr/CaretRight';
import { Pause } from '@phosphor-icons/react/dist/csr/Pause';
import { Play } from '@phosphor-icons/react/dist/csr/Play';
import { IconAction } from './Controls';
import { fmt, md, signed, type Snapshot } from './data';

const preferred = ['000001.SH', 'sp_500', 'gold', 'us10y'];
const pageSize = 4;
function motionAllowed() {
  const setting = document.documentElement.dataset.motion;
  return (
    setting === 'full' ||
    (setting !== 'reduce' && !matchMedia('(prefers-reduced-motion: reduce)').matches)
  );
}
function useAutomaticAdvance(
  running: boolean,
  pages: number,
  advance: (f: (n: number) => number) => void,
) {
  useEffect(() => {
    if (!running || pages < 2) return;
    const pref = matchMedia('(prefers-reduced-motion: reduce)');
    let timer: ReturnType<typeof setInterval> | undefined;
    const update = () => {
      clearInterval(timer);
      if (!document.hidden && motionAllowed())
        timer = setInterval(() => advance((n) => (n + 1) % pages), 8000);
    };
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-motion'],
    });
    pref.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      clearInterval(timer);
      observer.disconnect();
      pref.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [running, pages, advance]);
}
export function QuoteCarousel({
  quotes,
  active = true,
}: {
  quotes: Snapshot['quotes'];
  active?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const sorted = [
    ...preferred.flatMap((code) => quotes.filter((q) => q.code === code)),
    ...quotes.filter((q) => !preferred.includes(q.code)),
  ];
  const count = Math.ceil(sorted.length / pageSize);
  const page = Math.min(index, Math.max(0, count - 1));
  useAutomaticAdvance(active && !paused && !hover && !focus, count, setIndex);
  const move = (step: number) => setIndex((page + step + count) % count);
  return (
    <section
      className="mo-quotes"
      aria-label="市场概览"
      aria-roledescription="轮播"
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      onFocusCapture={() => setFocus(true)}
      onBlurCapture={(e) => setFocus(e.currentTarget.contains(e.relatedTarget))}
    >
      <div className="mo-heading">
        <h2>市场概览</h2>
        {count > 1 && (
          <div className="mo-quote-controls">
            <IconAction label={paused ? '继续轮播' : '暂停轮播'} onClick={() => setPaused(!paused)}>
              {paused ? <Play /> : <Pause />}
            </IconAction>
            <IconAction label="上一组行情" onClick={() => move(-1)}>
              <CaretLeft />
            </IconAction>
            <span aria-label={`第 ${page + 1} 组，共 ${count} 组`}>
              {page + 1} / {count}
            </span>
            <IconAction label="下一组行情" onClick={() => move(1)}>
              <CaretRight />
            </IconAction>
          </div>
        )}
      </div>
      {count ? (
        <div className="mo-quote-row">
          {sorted.slice(page * pageSize, (page + 1) * pageSize).map((q) => (
            <div key={q.code}>
              <div>
                {q.name}
                <time dateTime={q.date} title={q.date}>
                  {md(q.date)}
                </time>
              </div>
              <strong title={q.unit}>
                {fmt(q.price)}
                {q.unit === '%' ? '%' : ''}
              </strong>
              <small title={'比较日 ' + q.base}>
                {signed(q.change)}
                {q.deltaUnit}
              </small>
            </div>
          ))}
        </div>
      ) : (
        <p className="mo-caption">本期暂无行情</p>
      )}
    </section>
  );
}
