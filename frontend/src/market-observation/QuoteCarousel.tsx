import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Tooltip } from '../../ui/Tooltip';
import { QuoteTrend } from './QuoteTrend';
import { TurnoverDetails } from './MarketCards';
import type { Ask } from './EtfCard';
import {
  changeDirection,
  fmt,
  quotePriceDigits,
  signed,
  sum,
  turnoverTitle,
  type Snapshot,
} from './data';

const groups = [
  [
    ['turnover', turnoverTitle],
    ['000001.SH', '上证指数'],
    ['000985.CSI', '中证全指'],
    ['000688.SH', '科创 50'],
  ],
  [
    ['399006.SZ', '创业板指'],
    ['hk_hsi', '恒生指数'],
    ['hk_hstech', '恒生科技'],
    ['nikkei_225', '日经 225'],
  ],
  [
    ['kospi', '韩国 KOSPI'],
    ['sp_500', '标普 500'],
    ['nasdaq_composite', '纳斯达克综合'],
    ['sox', '费城半导体'],
  ],
  [
    ['usd_cny_cfets_2300', '人民币汇率'],
    ['gold', '黄金期货'],
    ['wti_oil', 'WTI 原油期货'],
    ['us10y', '10 年期美债'],
  ],
];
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

function QuoteValue({
  quote,
  turnover,
}: {
  quote: Pick<Snapshot['quotes'][number], 'price' | 'unit' | 'change' | 'deltaUnit'>;
  turnover: boolean;
}) {
  const precision = turnover ? 1 : 2;
  const change = Number(quote.change.toFixed(precision)) || 0;
  const direction = changeDirection(change);
  const trillions = turnover && quote.price >= 10_000;
  return (
    <span className="mo-quote-value" data-direction={direction} data-turnover={turnover}>
      <strong>
        {fmt(trillions ? quote.price / 10_000 : quote.price, quotePriceDigits(quote.unit))}
        {quote.unit === '%' && '%'}
        {turnover && <small>{trillions ? '万亿元' : '亿元'}</small>}
      </strong>
      <span className="mo-quote-change">
        {signed(change, precision)}
        {quote.deltaUnit}
      </span>
    </span>
  );
}

function QuoteTile({
  name,
  fullName,
  value,
  turnover,
  today,
  open,
  focus,
}: {
  name: string;
  fullName: string;
  value?: Parameters<typeof QuoteValue>[0]['quote'] & { date: string };
  turnover: boolean;
  today: string;
  open: () => void;
  focus: (visible: boolean) => void;
}) {
  if (!value)
    return (
      <div className="mo-quote" data-unavailable>
        <span className="mo-quote-label">
          <span>{name}</span>
        </span>
        <span className="mo-caption">暂无行情</span>
      </div>
    );
  const trigger = (
    <button
      className="mo-quote"
      type="button"
      aria-haspopup="dialog"
      aria-label={fullName + (turnover ? '明细' : '走势')}
      onClick={open}
      onFocus={(e) => focus(e.currentTarget.matches(':focus-visible'))}
      onBlur={() => focus(false)}
    >
      <span className="mo-quote-label">
        <span>{name}</span>
        {value.date !== today && <time dateTime={value.date}>{value.date.slice(5)}</time>}
      </span>
      <QuoteValue quote={value} turnover={turnover} />
    </button>
  );
  if (turnover) {
    const description =
      fmt(value.price) + ' 亿元，较前 5 个交易日均值 ' + signed(value.change, 1) + '%';
    return <Tooltip content={description}>{trigger}</Tooltip>;
  }
  return trigger;
}

function turnoverQuote(rows: Snapshot['volume']) {
  const last = rows.at(-1);
  if (!last || rows.length < 6) return;
  const price = sum(last.amount);
  const average = sum(rows.slice(-6, -1).map((day) => sum(day.amount))) / 5;
  if (average > 0)
    return {
      date: last.day,
      price,
      unit: '亿元',
      change: 100 * (price / average - 1),
      deltaUnit: '%',
    };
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
  const [page, setPage] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const [selected, select] = useState<Snapshot['quotes'][number] | 'turnover'>();
  const today = useToday();
  const turnover = turnoverQuote(s.volume);
  const row = useQuoteTransition(page);
  useAutomaticAdvance(
    active && !hovered && !keyboardFocus && !selected,
    page,
    groups.length,
    setPage,
  );
  return (
    <section className="mo-quotes" aria-label="市场概览" aria-roledescription="轮播">
      <div className="mo-heading">
        <h2>市场概览</h2>
        <PageIndicators page={page} count={groups.length} select={setPage} />
      </div>
      <div
        className="mo-quote-row"
        ref={row}
        onPointerOver={(e) =>
          setHovered(e.pointerType !== 'touch' && !!(e.target as Element).closest('.mo-quote'))
        }
        onPointerLeave={() => setHovered(false)}
      >
        {groups[page].map(([code, name]) => {
          const quote = s.quotes.find((q) => q.code === code);
          const isTurnover = code === 'turnover';
          return (
            <QuoteTile
              key={code}
              name={name}
              fullName={quote?.name ?? name}
              value={isTurnover ? turnover : quote}
              turnover={isTurnover}
              today={today}
              open={() => select(isTurnover ? 'turnover' : quote)}
              focus={setKeyboardFocus}
            />
          );
        })}
      </div>
      {selected === 'turnover' && (
        <TurnoverDetails s={s} ask={ask} close={() => select(undefined)} />
      )}
      {selected && selected !== 'turnover' && (
        <QuoteTrend s={s} quote={selected} ask={ask} close={() => select(undefined)} />
      )}
    </section>
  );
}
