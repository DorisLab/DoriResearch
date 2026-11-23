import * as Dialog from '@radix-ui/react-dialog';
import { X } from '@phosphor-icons/react/dist/csr/X';
import { useRef, type ReactNode } from 'react';
import { Tooltip } from '../../ui/Tooltip';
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
  children,
}: {
  title: string;
  open: boolean;
  close: () => void;
  children: ReactNode;
}) {
  const trigger = useRef<HTMLElement | null>(null);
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
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
