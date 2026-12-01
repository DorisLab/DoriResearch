import { useRef, useState, type ReactNode } from 'react';
import * as Menu from '@radix-ui/react-dropdown-menu';
import * as Dialog from '@radix-ui/react-dialog';
import { DotsThree } from '@phosphor-icons/react/dist/csr/DotsThree';
import { X } from '@phosphor-icons/react/dist/csr/X';
import './data-view.css';

export interface DataView {
  columns: string[];
  rows: string[][];
  context?: string;
}
export function dataText(view: DataView) {
  const cell = (s: string) => (/["\t\r\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s);
  return [view.columns, ...view.rows].map((row) => row.map(cell).join('\t')).join('\n');
}

async function copyText(text: string) {
  // The embedded reader is sandboxed, so prefer the user-initiated copy event.
  let written = false;
  const copy = (event: ClipboardEvent) => {
    if (!event.clipboardData) return;
    event.clipboardData.setData('text/plain', text);
    written = true;
    event.preventDefault();
  };
  document.addEventListener('copy', copy);
  try {
    if (document.execCommand?.('copy') && written) return;
  } finally {
    document.removeEventListener('copy', copy);
  }
  await navigator.clipboard.writeText(text);
}

interface Actions {
  label: string;
  read(): DataView;
  cite(view: DataView): void;
  chart?: boolean;
  disabled?: boolean;
}
export function DataActions({ label, read, cite, chart, disabled }: Actions) {
  const [preview, show] = useState<DataView>();
  const [feedback, report] = useState('');
  const button = useRef<HTMLButtonElement>(null);
  const action = (fn: (view: DataView) => unknown) => {
    try {
      fn(read());
    } catch (error) {
      report(String(error));
    }
  };
  return (
    <div className="data-actions">
      {feedback && <small role="status">{feedback}</small>}
      <Menu.Root
        onOpenChange={(open) => {
          if (open) report('');
        }}
      >
        <Menu.Trigger
          ref={button}
          disabled={disabled}
          type="button"
          className="data-trigger"
          aria-label={label + '操作'}
        >
          <DotsThree />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content className="data-menu" align="end" collisionPadding={8} sideOffset={4}>
            <Menu.Item onSelect={() => action(cite)}>引用到对话</Menu.Item>
            {chart && <Menu.Item onSelect={() => action(show)}>查看数据</Menu.Item>}
            <Menu.Item
              onSelect={() =>
                action((view) => {
                  void copyText(dataText(view)).then(
                    () => report('已复制'),
                    () => report('复制失败，请重试'),
                  );
                })
              }
            >
              复制数据
            </Menu.Item>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
      {preview && (
        <DataPreview
          label={label}
          view={preview}
          cite={cite}
          close={() => show(undefined)}
          restoreFocus={() => button.current?.focus()}
        />
      )}
    </div>
  );
}

export function TableBlock({
  label,
  children,
  cite,
  context,
  tools,
}: {
  label: string;
  children: ReactNode;
  tools?: ReactNode;
  cite(view: DataView): void;
  context?: string;
}) {
  const block = useRef<HTMLDivElement>(null);
  const read = (): DataView => {
    const table = block.current?.querySelector('table');
    if (!table) throw Error('表格正在读取');
    const cells = (row: HTMLTableRowElement) =>
      Array.from(row.cells).flatMap((cell) => [
        cell.innerText?.trim().replace(/\s+/g, ' ') ?? cell.textContent?.trim() ?? '',
        ...Array<string>(cell.colSpan - 1).fill(''),
      ]);
    return {
      columns: table.tHead?.rows[0] ? cells(table.tHead.rows[0]) : [],
      rows: Array.from(table.rows)
        .filter((row) => row.parentElement !== table.tHead)
        .map(cells),
      context,
    };
  };
  return (
    <div className="data-block" ref={block}>
      <div className="data-toolbar">
        {tools}
        <DataActions label={label} read={read} cite={cite} />
      </div>
      {children}
    </div>
  );
}

function PreviewTable({ view }: { view: DataView }) {
  return (
    <div className="data-preview" tabIndex={0}>
      <table>
        <thead>
          <tr>
            {view.columns.map((v, i) => (
              <th key={i}>{v}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {view.rows.map((row, i) => (
            <tr key={i}>
              {row.map((v, j) => (
                <td key={j}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DataPreview({
  label,
  view,
  cite,
  close,
  restoreFocus,
}: Pick<Actions, 'label' | 'cite'> & { view: DataView; close(): void; restoreFocus(): void }) {
  const pageSize = 250;
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(view.rows.length / pageSize));
  const current =
    pages === 1
      ? view
      : {
          ...view,
          context: [view.context, '第 ' + (page + 1) + ' / ' + pages + ' 页']
            .filter(Boolean)
            .join(' · '),
          rows: view.rows.slice(page * pageSize, (page + 1) * pageSize),
        };
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="data-overlay" />
        <Dialog.Content
          className="data-dialog"
          aria-describedby={undefined}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            restoreFocus();
          }}
        >
          <header>
            <Dialog.Title>{label} · 数据</Dialog.Title>
            <DataActions
              label={label + '数据'}
              read={() => current}
              cite={(snapshot) => {
                cite(snapshot);
                close();
              }}
            />
            <Dialog.Close className="data-trigger" aria-label="关闭">
              <X />
            </Dialog.Close>
          </header>
          {view.context && <p className="data-context">{view.context}</p>}
          <PreviewTable view={current} />
          {pages > 1 && (
            <nav className="data-pages" aria-label="数据分页">
              <button disabled={!page} onClick={() => setPage(page - 1)}>
                上一页
              </button>
              <span>
                {page + 1} / {pages}
              </span>
              <button disabled={page + 1 === pages} onClick={() => setPage(page + 1)}>
                下一页
              </button>
            </nav>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
