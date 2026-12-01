import * as Dialog from '@radix-ui/react-dialog';
import { X } from '@phosphor-icons/react/dist/csr/X';
import type { EChartsType } from 'echarts/core';
import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import { Tooltip } from '../../ui/Tooltip';
import { TextButton } from '../../ui/TextButton';

export function observeChartAppearance(node: HTMLElement, chart: EChartsType, draw: () => void) {
  draw();
  const size = new ResizeObserver(() => {
    chart.resize();
    draw();
  });
  size.observe(node);
  const appearance = new MutationObserver(draw);
  appearance.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme', 'style'],
  });
  return () => {
    size.disconnect();
    appearance.disconnect();
    chart.dispose();
  };
}

export function marketTooltip(rows: string[][]) {
  const panel = document.createElement('dl');
  panel.className = 'mo-quote-tooltip';
  for (const [label, value] of rows) {
    const left = document.createElement('dt');
    const right = document.createElement('dd');
    left.textContent = label;
    right.textContent = value;
    panel.append(left, right);
  }
  return panel;
}

export function ObservationHeader({
  title,
  action,
  open,
  children,
}: {
  title: string;
  action: string;
  open(): void;
  children: ReactNode;
}) {
  return (
    <div className="mo-heading mo-card-heading">
      <h2>{title}</h2>
      <div className="data-toolbar">
        <TextButton aria-haspopup="dialog" onClick={open}>
          {action}
        </TextButton>
        {children}
      </div>
    </div>
  );
}
export function IconAction({
  label,
  children,
  onClick,
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <Tooltip content={label}>
      <button className="icon icon-button" type="button" aria-label={label} onClick={onClick}>
        {children}
      </button>
    </Tooltip>
  );
}
export function Segments({
  label,
  values,
  selected,
  change,
}: {
  label: string;
  values: string[];
  selected: string;
  change: (v: string) => void;
}) {
  return (
    <div className="mo-segments" role="group" aria-label={label}>
      {values.map((v) => (
        <button type="button" key={v} aria-pressed={v === selected} onClick={() => change(v)}>
          {v}
        </button>
      ))}
    </div>
  );
}
export function ObservationDialog({
  title,
  open,
  close,
  widthOf,
  navigation,
  contentKey,
  children,
}: {
  title: string;
  open: boolean;
  close: () => void;
  widthOf?: RefObject<HTMLElement | null>;
  navigation?: ReactNode;
  contentKey?: string;
  children: ReactNode;
}) {
  const trigger = useRef<HTMLElement | null>(null);
  const [width, setWidth] = useState<number>();
  useLayoutEffect(() => {
    const anchor = widthOf?.current;
    if (!open || !anchor) return;
    const measure = () => setWidth(anchor.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(anchor);
    return () => observer.disconnect();
  }, [open, widthOf]);
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay mo-overlay" />
        <Dialog.Content
          className="dialog draft-dialog mo-dialog"
          style={width ? ({ '--dialog-content-width': width + 'px' } as CSSProperties) : undefined}
          aria-describedby={undefined}
          onOpenAutoFocus={() => {
            trigger.current = document.activeElement as HTMLElement;
          }}
          onCloseAutoFocus={(e) => {
            if (trigger.current?.isConnected) {
              e.preventDefault();
              trigger.current.focus();
            }
          }}
        >
          <div className="dialog-title-row">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="icon-button" aria-label="关闭">
              <X weight="light" />
            </Dialog.Close>
          </div>
          {navigation}
          <div className="mo-dialog-content" key={contentKey}>
            {children}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
