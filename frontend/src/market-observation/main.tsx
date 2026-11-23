import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowUp } from '@phosphor-icons/react/dist/csr/ArrowUp';
import { NotePencil } from '@phosphor-icons/react/dist/csr/NotePencil';
import { applyAppearance, receive, send } from '../embedded/bridge';
import { EtfCard } from './EtfCard';
import { SectorCard, TurnoverCard, Quotes } from './MarketCards';
import { IconAction, ObservationDialog } from './Controls';
import { draftKey, ids, readDraft, reference, type Draft, type Ref, type Snapshot } from './data';
import '../styles/base.css';
import '../styles/typography.css';
import '../styles/preview.css';
import './market.css';

function useAppearance() {
  useEffect(() => {
    const system = matchMedia('(prefers-color-scheme: dark)');
    let host = false;
    const sync = () => {
      if (!host) document.documentElement.dataset.theme = system.matches ? 'dark' : 'light';
    };
    sync();
    system.addEventListener('change', sync);
    const stop =
      window.parent !== window
        ? receive((type, payload) => {
            if (type === 'hello') send('ready', { capabilities: [] });
            if ((type === 'appearance' || type === 'init') && payload.appearance) {
              host = true;
              applyAppearance(payload.appearance);
            }
          })
        : () => {};
    if (window.parent !== window) send('ready', { capabilities: [] });
    return () => {
      system.removeEventListener('change', sync);
      stop();
    };
  }, []);
}

function SavedDraft({
  draft,
  persisted,
  close,
  edit,
}: {
  draft: Draft | null;
  persisted: boolean;
  close: () => void;
  edit: (q: string, ref: Ref) => void;
}) {
  const [copyState, copyStatus] = useState('');
  const content = draft
    ? draft.question +
      '\n\n' +
      draft.reference.title +
      '\n' +
      JSON.stringify(draft.reference, null, 2)
    : '';
  async function copy() {
    try {
      await navigator.clipboard.writeText(content);
      copyStatus('已复制');
    } catch {
      copyStatus('manual');
    }
  }
  return (
    <ObservationDialog open close={close} title="研究草稿">
      {draft ? (
        <>
          <p className="mo-draft-text">{draft.question}</p>
          <p>引用 · {draft.reference.title}</p>
          {!persisted && <p>此窗口内暂存，可复制留存。</p>}
          <div className="mo-tools">
            <button className="primary" onClick={copy}>
              {copyState === '已复制' ? '已复制' : '复制问题和引用'}
            </button>
            <button
              className="quiet"
              onClick={() => {
                close();
                edit(draft.question, draft.reference);
              }}
            >
              继续编辑
            </button>
          </div>
          {copyState === 'manual' && (
            <textarea
              aria-label="可复制的草稿"
              readOnly
              value={content}
              onFocus={(e) => e.target.select()}
            />
          )}
        </>
      ) : (
        <p>还没有保存的研究草稿。</p>
      )}
    </ObservationDialog>
  );
}
function useResearchDraft(s: Snapshot) {
  const input = useRef<HTMLInputElement>(null);
  const [text, write] = useState(''),
    [ref, attach] = useState<Ref | null>(null),
    [draft, save] = useState<Draft | null>(readDraft),
    [open, show] = useState(false),
    [persisted, markPersisted] = useState(true);
  function ask(q: string, source: Ref) {
    write(q);
    attach(source);
    requestAnimationFrame(() => input.current?.focus());
  }
  function submit() {
    if (!text.trim()) return;
    const next = {
      question: text.trim(),
      reference:
        ref ??
        reference(
          s,
          '市场观察 · ' + s.cutoff,
          { 日期: s.cutoff, 整体净申赎: s.flow.at(-1)?.net, 币种: '人民币', 单位: '元' },
          [ids.flow, ids.calendar],
        ),
    };
    save(next);
    try {
      localStorage.setItem(draftKey, JSON.stringify(next));
      markPersisted(true);
    } catch {
      markPersisted(false);
    }
    show(true);
  }
  return { input, text, write, ref, attach, draft, open, show, persisted, ask, submit };
}
function App({ s }: { s: Snapshot }) {
  useAppearance();
  const { input, text, write, ref, attach, draft, open, show, persisted, ask, submit } =
    useResearchDraft(s);
  return (
    <div className="mo">
      <EtfCard s={s} ask={ask} />
      <div className="mo-pair">
        <TurnoverCard s={s} ask={ask} />
        <SectorCard s={s} ask={ask} />
      </div>
      <Quotes s={s} />
      <form
        className="mo-composer"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {ref && (
          <div className="mo-ref">
            引用 · {ref.title}
            <button type="button" aria-label="移除引用" onClick={() => attach(null)}>
              ×
            </button>
          </div>
        )}
        <div className="mo-input-row">
          <IconAction
            label="查看研究草稿"
            onClick={() => {
              show(true);
            }}
          >
            <NotePencil />
          </IconAction>
          <input
            ref={input}
            aria-label="研究问题"
            placeholder="从今天的变化继续追问…"
            value={text}
            onChange={(e) => write(e.target.value)}
            maxLength={1600}
          />
          <button
            className="mo-submit"
            type="submit"
            disabled={!text.trim()}
            aria-label="保存研究草稿"
            title="保存研究草稿"
          >
            <ArrowUp />
          </button>
        </div>
      </form>
      {open && (
        <SavedDraft draft={draft} persisted={persisted} close={() => show(false)} edit={ask} />
      )}
    </div>
  );
}
const s: Snapshot = JSON.parse(document.getElementById('snapshot')!.textContent!);
createRoot(document.getElementById('root')!).render(<App s={s} />);
