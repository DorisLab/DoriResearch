import { ReadingHeader } from '../../ui/ReadingPage';
import { ResearchIcon } from './ResearchIcon';
import { ArrowUpRight, DownloadSimple } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { hostDownload } from './download';
import { type ResearchHost, type Target } from '../types';
import { PublicationMore } from '../../ui/PublicationMore';

export function OpenLink({
  target,
  host,
  children,
}: {
  target: Target;
  host: ResearchHost;
  children?: ReactNode;
}) {
  return (
    <button className="text-link" onClick={() => host.open(target)}>
      {children ?? target.title}
      <ArrowUpRight />
    </button>
  );
}
export function PageHeader({
  target,
  host,
  tools,
  summary,
  metadata,
}: {
  target: Target;
  host: ResearchHost;
  tools?: ReactNode;
  summary?: string;
  metadata?: ReactNode;
}) {
  return (
    <ReadingHeader detail title={target.title} icon={<ResearchIcon kind={target.kind} />}>
      {summary && <p className="lede">{summary}</p>}
      <div className="report-toolbar">
        <div className="report-metadata">
          {metadata}
          {host.publicationActions?.archived && <span>已归档</span>}
        </div>
        <div className="report-actions">
          {tools}
          {host.publicationActions && <PublicationMore {...host.publicationActions} />}
        </div>
      </div>
    </ReadingHeader>
  );
}
export function Download({ path, children }: { path: string; children: ReactNode }) {
  return (
    <button className="text-link" onClick={() => hostDownload(path)}>
      <DownloadSimple />
      {children}
    </button>
  );
}
