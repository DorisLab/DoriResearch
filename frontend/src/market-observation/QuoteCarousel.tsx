import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { QuoteTrend } from './QuoteTrend';
import type { Ask } from './EtfCard';
import { fmt, signed, type Snapshot } from './data';

const preferred = ['000001.SH', 'sp_500', 'gold', 'us10y'];
const pageSize = 4;
const beijingDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' });
function useToday() {
  const [day, setDay] = useState(() => beijingDate.format(new Date()));
  useEffect(() => {
    const sync = () => setDay(beijingDate.format(new Date()));
    const midnight = Date.parse(day + 'T00:00:00+08:00') + 86_400_000;
    const timer = window.setTimeout(sync, Math.max(0, midnight - Date.now()));
    document.addEventListener('visibilitychange', sync);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [day]);
  return day;
}

function useAutomaticAdvance(
  running: boolean,
  page: number,
  count: number,
  select: (page: number) => void,
) {
  useEffect(() => {
    if (!running || count < 2) return;
    const pref = matchMedia('(prefers-reduced-motion: reduce)');
    let timer: number;
    const update = () => {
      clearTimeout(timer);
      if (!document.hidden && motionAllowed()) {
        timer = window.setTimeout(() => select((page + 1) % count), 8000);
      }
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
      clearTimeout(timer);
      observer.disconnect();
      pref.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [running, page, count, select]);
}

function motionAllowed() {
  const setting = document.documentElement.dataset.motion;
  return (
    setting === 'full' ||
    (setting !== 'reduce' && !matchMedia('(prefers-reduced-motion: reduce)').matches)
  );
}

function useQuoteTransition(page: number) {
  const row = useRef<HTMLDivElement>(null);
  const previousPage = useRef(page);
  useLayoutEffect(() => {
    if (previousPage.current === page) return;
    previousPage.current = page;
    if (!motionAllowed()) return;
    const animation = row.current?.animate(
      [
        { opacity: 0.35, transform: 'translateX(7px)' },
        { opacity: 1, transform: 'translateX(0)' },
      ],
      { duration: 240, easing: 'ease-out' },
    );
    return () => animation?.cancel();
  }, [page]);
  return row;
}

function PageIndicators({
  page,
  count,
  select,
}: {
  page: number;
  count: number;
  select(page: number): void;
}) {
  return (
    <div className="mo-page-dots" role="group" aria-label="行情分页">
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          type="button"
          aria-label={'第 ' + (i + 1) + ' 组行情'}
          aria-current={i === page ? 'page' : undefined}
          onClick={() => select(i)}
        />
      ))}
    </div>
  );
}

function QuoteValue({ quote }: { quote: Snapshot['quotes'][number] }) {
  const change = Number(quote.change.toFixed(2)) || 0;
  const direction = change > 0 ? 'up' : change < 0 ? 'down' : 'flat';
  return (
    <span className="mo-quote-value" data-direction={direction}>
      <strong>
        {fmt(quote.price)}
        {quote.unit === '%' ? '%' : ''}
      </strong>
      <span className="mo-quote-change">
        {signed(change)}
        {quote.deltaUnit}
      </span>
    </span>
  );
}

export function QuoteCarousel({
  s,
  ask,
  active = true,
}: {
  s: Snapshot;
  ask: Ask;
  active?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const [selected, select] = useState<Snapshot['quotes'][number]>();
  const today = useToday();
  const sorted = [
    ...preferred.flatMap((code) => s.quotes.filter((q) => q.code === code)),
    ...s.quotes.filter((q) => !preferred.includes(q.code)),
  ];
  const count = Math.ceil(sorted.length / pageSize);
  const page = Math.min(index, Math.max(0, count - 1));
  const row = useQuoteTransition(page);
  useAutomaticAdvance(active && !hovered && !keyboardFocus && !selected, page, count, setIndex);
  return (
    <section className="mo-quotes" aria-label="市场概览" aria-roledescription="轮播">
      <div className="mo-heading">
        <h2>市场概览</h2>
        {count > 1 && <PageIndicators page={page} count={count} select={setIndex} />}
      </div>
      {count ? (
        <div className="mo-quote-row" ref={row}>
          {sorted.slice(page * pageSize, (page + 1) * pageSize).map((q) => (
            <button
              key={q.code}
              className="mo-quote"
              type="button"
              aria-haspopup="dialog"
              aria-label={q.name + '走势'}
              onClick={() => select(q)}
              onPointerEnter={(e) => {
                if (e.pointerType !== 'touch') setHovered(true);
              }}
              onPointerLeave={() => setHovered(false)}
              onFocus={(e) => setKeyboardFocus(e.currentTarget.matches(':focus-visible'))}
              onBlur={() => setKeyboardFocus(false)}
            >
              <span className="mo-quote-label">
                <span>{q.name}</span>
                {q.date !== today && <time dateTime={q.date}>{q.date.slice(5)}</time>}
              </span>
              <QuoteValue quote={q} />
            </button>
          ))}
        </div>
      ) : (
        <p className="mo-caption">本期暂无行情</p>
      )}
      {selected && <QuoteTrend s={s} quote={selected} ask={ask} close={() => select(undefined)} />}
    </section>
  );
}
