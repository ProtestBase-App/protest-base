import { deleteEvent, EventNotDraftError, publishDraft } from '@/services/event.service';
import {
  BATCH_CAP,
  BatchResult,
  BatchStopReason,
  useSequentialBatch,
  UseSequentialBatchReturn,
} from '@/hooks/useSequentialBatch';

export const BATCH_PUBLISH_CAP = BATCH_CAP;

export type { BatchStopReason };

export interface BatchPublishResult extends Omit<BatchResult, 'succeededIds'> {
  publishedIds: string[];
}

interface UseBatchPublishReturn extends Omit<UseSequentialBatchReturn, 'run'> {
  run: (ids: string[]) => Promise<BatchPublishResult>;
}

export function useBatchPublish(): UseBatchPublishReturn {
  const { running, progressLabel, run } = useSequentialBatch({
    operation: (id) => publishDraft(id),
    isAlreadyDone: (error) => error instanceof EventNotDraftError,
    logLabel: '[BatchPublish]',
  });

  return {
    running,
    progressLabel,
    run: async (ids) => {
      const { succeededIds, ...rest } = await run(ids);
      return { ...rest, publishedIds: succeededIds };
    },
  };
}

export interface BatchDeleteResult extends Omit<BatchResult, 'succeededIds'> {
  deletedIds: string[];
}

interface UseBatchDeleteReturn extends Omit<UseSequentialBatchReturn, 'run'> {
  run: (ids: string[]) => Promise<BatchDeleteResult>;
}

export function useBatchDelete(): UseBatchDeleteReturn {
  const { running, progressLabel, run } = useSequentialBatch({
    operation: (id) => deleteEvent(id),
    logLabel: '[BatchDelete]',
  });

  return {
    running,
    progressLabel,
    run: async (ids) => {
      const { succeededIds, ...rest } = await run(ids);
      return { ...rest, deletedIds: succeededIds };
    },
  };
}
