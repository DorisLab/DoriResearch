import { ReadingPage, ReadingHeader } from '../ui/ReadingPage';
import { ReadingTabPanel, ReadingTabs } from '../ui/ReadingTabs';
import { useCallback, useId, useLayoutEffect, useRef } from 'react';
import { ResearchIcon } from './components/ResearchIcon';
import { StudyEntries, StrategyEntries } from './components/StudioEntries';
import { StudioToolbar, StudioPagination } from './components/StudioToolbar';
import { useStored } from './storage';
import { initial, valid, listView, type ListState, type Section } from './studioState';
import { usePublicationPage } from './usePublicationPage';
import type { PublicationSummary } from './publicationContracts';
import type { ResearchHost } from './types';
const empty: PublicationSummary[] = [];
const sections = (['study', 'strategy'] as const).map((id) => ({
  id,
  label: (
    <>
      <ResearchIcon kind={id} />
      {id === 'study' ? '研究' : '策略'}
    </>
  ),
}));
export function Studio({
  host,
  publications = empty,
}: {
  host: ResearchHost;
  publications?: PublicationSummary[];
}) {
  const [state, setState, restored] = useStored('dorislab.research.studio.v2', initial, valid);
  const scroll = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const view = listView(state, publications);
  const { page, pending, error, retry } = usePublicationPage(
    host,
    {
      kind: state.section,
      query: view.query,
      series: state.section === 'study' ? view.series : '',
      sort: view.sort,
      page: view.page,
    },
    publications,
    restored,
  );
  const patch = useCallback(
    (value: Partial<ListState>) =>
      setState((current) => ({
        ...current,
        views: {
          ...current.views,
          [current.section]: { ...current.views[current.section], ...value },
        },
      })),
    [setState],
  );
  useLayoutEffect(() => {
    if (!restored || !page) return;
    if (page.page !== view.page) patch({ page: page.page });
    if (scroll.current) scroll.current.scrollTop = view.scroll;
  }, [restored, page, state.section, view.page, view.scroll, patch]);
  return (
    <div className="studio-shell">
      <div
        className="studio-scroll"
        ref={scroll}
        onScroll={(event) => {
          if (page) patch({ scroll: event.currentTarget.scrollTop });
        }}
      >
        <ReadingPage className="studio-content">
          <StudioHeader
            panelId={panelId}
            section={state.section}
            change={(section) => setState((current) => ({ ...current, section }))}
          />
          <ReadingTabPanel id={panelId} value={state.section}>
            <StudioToolbar
              section={state.section}
              view={view}
              series={publications.filter((p) => p.reference.kind === 'series')}
              change={(value) => patch({ ...value, page: 1, scroll: 0 })}
            />
            <StudioResults
              section={state.section}
              host={host}
              publications={publications}
              page={page}
              pending={pending}
              error={error}
              retry={retry}
              filtered={!!(view.query || view.series)}
              change={(next) => patch({ page: next, scroll: 0 })}
            />
          </ReadingTabPanel>
        </ReadingPage>
      </div>
    </div>
  );
}

function StudioHeader({
  panelId,
  section,
  change,
}: {
  panelId: string;
  section: Section;
  change(section: Section): void;
}) {
  return (
    <ReadingHeader title="我的研究室" icon={<ResearchIcon kind="research-room" />}>
      <ReadingTabs
        label="我的研究室板块"
        panelId={panelId}
        items={sections}
        value={section}
        onChange={change}
      />
    </ReadingHeader>
  );
}

function StudioResults({
  section,
  host,
  publications,
  page,
  pending,
  error,
  retry,
  filtered,
  change,
}: {
  section: Section;
  host: ResearchHost;
  publications: PublicationSummary[];
  page?: import('./types').PublicationPage;
  pending: boolean;
  error?: string;
  retry(): void;
  filtered: boolean;
  change(page: number): void;
}) {
  return (
    <div aria-busy={pending}>
      {error ? (
        <p role="alert">
          成果暂时无法读取。<button onClick={retry}>重试</button>
        </p>
      ) : page ? (
        <>
          {page.items.length === 0 ? (
            <p className="empty">{filtered ? '没有符合条件的成果。' : '还没有成果。'}</p>
          ) : (
            <>
              {section === 'study' && (
                <StudyEntries items={page.items} publications={publications} host={host} />
              )}
              {section === 'strategy' && (
                <StrategyEntries items={page.items} publications={publications} host={host} />
              )}
            </>
          )}
          <StudioPagination total={page.total} page={page.page} change={change} />
        </>
      ) : (
        <p className="empty" role="status">
          正在读取成果…
        </p>
      )}
    </div>
  );
}
