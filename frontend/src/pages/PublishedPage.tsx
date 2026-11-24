import { useRef } from 'react';
import { ArticleContents } from '../components/ArticleContents';
import { ReadingPage } from '../../ui/ReadingPage';
import { SavedTime } from '../components/SavedTime';
import { publicationLabel } from '../components/StudioEntries';
import type { PublicationContent } from '../publicationContracts';
import type { ResearchHost } from '../types';
import { PageHeader } from '../components/Common';
import { RelatedPublications } from '../components/RelatedPublications';
import { PublicationFiles } from '../../ui/PublicationFiles';
import { TextSelection } from '../components/TextSelection';
import { BacktestPanel } from '../components/BacktestPanel';
import { StrategyResults } from '../components/StrategyResults';
import { PublishedMarkdown } from './PublishedMarkdown';

export const kindLabel = { study: '研究', strategy: '策略', run: '回测结果', series: '系列' };
function parentStrategy(content: PublicationContent) {
  return content.item.reference.kind === 'run'
    ? content.related?.find(
        (entry) =>
          !entry.unavailable &&
          entry.reference.kind === 'strategy' &&
          content.references.some(
            (ref) =>
              ref.kind === 'strategy' &&
              ref.id === entry.reference.id &&
              ref.version === entry.reference.version,
          ),
      )
    : undefined;
}
export function PublishedPage({
  content,
  host,
}: {
  content: PublicationContent;
  host: ResearchHost;
}) {
  const body = useRef<HTMLElement>(null);
  const { item } = content;
  const target = { ...item.reference, title: item.title };
  const parent = parentStrategy(content);
  return (
    <ReadingPage className="report-page research-content">
      <PageHeader
        target={target}
        host={host}
        summary={item.summary}
        tools={<ArticleContents body={body} revision={content.body} />}
        metadata={
          <>
            {publicationLabel(item) && (
              <span className="source-mark">{publicationLabel(item)}</span>
            )}
            <span>
              更新于 <SavedTime value={item.registered_at} />
            </span>
            {parent && (
              <button
                className="text-link"
                onClick={() => host.open({ ...parent.reference, title: parent.title })}
              >
                所属策略 · {parent.title}
              </button>
            )}
          </>
        }
      />
      <main className="report-body published-body">
        <TextSelection source={target} host={host}>
          <section id="body" ref={body}>
            <PublishedMarkdown
              key={`${item.reference.kind}:${item.reference.id}@${item.reference.version}`}
              content={content}
              host={host}
            />
          </section>
        </TextSelection>
        {content.config?.backtest && (
          <BacktestPanel
            key={`${item.reference.id}:${item.reference.version}`}
            config={content.config.backtest}
            initial={content.config.parameters}
            reference={item.reference}
            host={host}
          />
        )}
        {item.reference.kind === 'strategy' && host.request && (
          <StrategyResults reference={item.reference} host={host} />
        )}
        {content.revision_note && <p className="revision-note">{content.revision_note}</p>}
        <RelatedPublications
          key={target.id}
          content={
            parent
              ? { ...content, related: content.related?.filter((entry) => entry !== parent) }
              : content
          }
          host={host}
        />
        <PublicationFiles files={content.files} open={(path) => host.previewFile?.(path)} />
      </main>
    </ReadingPage>
  );
}
