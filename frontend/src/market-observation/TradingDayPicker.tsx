import * as Popover from '@radix-ui/react-popover';
import { CalendarBlank } from '@phosphor-icons/react/dist/csr/CalendarBlank';
import { CaretLeft } from '@phosphor-icons/react/dist/csr/CaretLeft';
import { CaretRight } from '@phosphor-icons/react/dist/csr/CaretRight';
import { useRef, useState, type RefObject } from 'react';

const monthLabel = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
const weekdays = ['一', '二', '三', '四', '五', '六', '日'];
const monthOf = (day: string) => day.slice(0, 7);
const dateIn = (month: string, day: number) => month + '-' + String(day).padStart(2, '0');

function CalendarDays({
  month,
  available,
  value,
  selected,
  choose,
}: {
  month: string;
  available: Set<string>;
  value: string;
  selected: RefObject<HTMLButtonElement | null>;
  choose: (day: string) => void;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const first = new Date(dateIn(month, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();

  function moveFocus(from: number, step: number) {
    for (let next = from + step; next >= 1 && next <= count; next += step) {
      if (!available.has(dateIn(month, next))) continue;
      grid.current?.querySelector<HTMLButtonElement>(`[data-day="${next}"]`)?.focus();
      break;
    }
  }

  return (
    <div className="mo-calendar-grid" ref={grid}>
      {weekdays.map((label) => (
        <span key={label} aria-hidden="true">
          {label}
        </span>
      ))}
      {Array.from({ length: count }, (_, i) => {
        const day = dateIn(month, i + 1);
        return (
          <button
            key={day}
            type="button"
            style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
            ref={day === value ? selected : undefined}
            data-day={i + 1}
            aria-label={day}
            aria-pressed={day === value}
            disabled={!available.has(day)}
            onClick={() => choose(day)}
            onKeyDown={(event) => {
              const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
              if (!step) return;
              event.preventDefault();
              moveFocus(i + 1, step);
            }}
          >
            {i + 1}
          </button>
        );
      })}
    </div>
  );
}

export function TradingDayPicker({
  days,
  value,
  onChange,
}: {
  days: string[];
  value: string;
  onChange: (day: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(monthOf(value));
  const selected = useRef<HTMLButtonElement>(null);
  const available = new Set(days);
  const months = [...new Set(days.map(monthOf))].sort();
  const monthIndex = months.indexOf(month);

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        if (next) setMonth(monthOf(value));
        setOpen(next);
      }}
    >
      <Popover.Trigger
        type="button"
        className="select-trigger mo-day-trigger"
        aria-label="观察交易日"
      >
        <CalendarBlank aria-hidden="true" />
        <time dateTime={value}>{value}</time>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="mo-calendar"
          aria-label="交易日日历"
          align="start"
          sideOffset={6}
          collisionPadding={8}
          onOpenAutoFocus={(event) => {
            if (!selected.current) return;
            event.preventDefault();
            selected.current.focus();
          }}
        >
          <div className="mo-calendar-heading">
            <button
              type="button"
              className="icon-button"
              aria-label="上一个有数据的月份"
              disabled={monthIndex <= 0}
              onClick={() => setMonth(months[monthIndex - 1])}
            >
              <CaretLeft />
            </button>
            <span aria-live="polite">{monthLabel.format(new Date(dateIn(month, 1)))}</span>
            <button
              type="button"
              className="icon-button"
              aria-label="下一个有数据的月份"
              disabled={monthIndex >= months.length - 1}
              onClick={() => setMonth(months[monthIndex + 1])}
            >
              <CaretRight />
            </button>
          </div>
          <CalendarDays
            month={month}
            available={available}
            value={value}
            selected={selected}
            choose={(day) => {
              onChange(day);
              setOpen(false);
            }}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
