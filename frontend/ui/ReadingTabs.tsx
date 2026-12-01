import type { ReactNode } from 'react';
import './reading-tabs.css';

function destination(key: string, index: number, count: number) {
  if (key === 'ArrowRight') return (index + 1) % count;
  if (key === 'ArrowLeft') return (index + count - 1) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
}

const tabId = (panelId: string, value: string) => panelId + '-' + value;

export function ReadingTabs<T extends string>({
  label,
  panelId,
  items,
  value,
  onChange,
}: {
  label: string;
  panelId: string;
  items: readonly { id: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="reading-tabs" role="tablist" aria-label={label}>
      {items.map((item, index) => (
        <button
          type="button"
          key={item.id}
          id={tabId(panelId, item.id)}
          role="tab"
          aria-controls={panelId}
          aria-selected={value === item.id}
          tabIndex={value === item.id ? 0 : -1}
          onClick={() => onChange(item.id)}
          onKeyDown={(event) => {
            const next = destination(event.key, index, items.length);
            if (next === undefined) return;
            event.preventDefault();
            const tab = items[next];
            event.currentTarget.ownerDocument.getElementById(tabId(panelId, tab.id))?.focus();
            onChange(tab.id);
          }}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export function ReadingTabPanel({
  id,
  value,
  children,
}: {
  id: string;
  value: string;
  children: ReactNode;
}) {
  return (
    <div role="tabpanel" id={id} aria-labelledby={tabId(id, value)}>
      {children}
    </div>
  );
}
