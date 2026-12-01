import { Tooltip } from './Tooltip';
import { Archive, ArrowCounterClockwise } from '@phosphor-icons/react';
import { TextButton } from './TextButton';
export interface PublicationActions {
  archived: boolean;
  busy: boolean;
  archive(): void;
}
export function PublicationMore({ archived, busy, archive }: PublicationActions) {
  return (
    <Tooltip content={archived ? '恢复到研究室' : '归档后可在归档记录中恢复，满 7 天自动删除'}>
      <TextButton className="publication-archive" onClick={archive} disabled={busy}>
        {archived ? <ArrowCounterClockwise /> : <Archive />}
        {archived ? '取消归档' : '归档'}
      </TextButton>
    </Tooltip>
  );
}
