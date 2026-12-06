import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { logger } from '@/utils/logger';

export const BATCH_CAP = 25;

export type BatchStopReason = 'done' | 'rateLimited' | 'backgrounded' | 'failed';

export interface BatchResult {
  succeededIds: string[];
  attempted: number;
  reason: BatchStopReason;
  error?: string;
}

export interface SequentialBatchOptions {
  operation: (id: string) => Promise<unknown>;
  isAlreadyDone?: (error: unknown) => boolean;
  logLabel: string;
}

export interface UseSequentialBatchReturn {
  running: boolean;
  progressLabel: string | null;
  run: (ids: string[]) => Promise<BatchResult>;
}

export function useSequentialBatch({
  operation,
  isAlreadyDone,
  logLabel,
}: SequentialBatchOptions): UseSequentialBatchReturn {
  const [running, setRunning] = useState(false);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);

  const backgroundedRef = useRef(false);
  const runningRef = useRef(false);

  const operationRef = useRef(operation);
  const isAlreadyDoneRef = useRef(isAlreadyDone);
  useEffect(() => {
    operationRef.current = operation;
    isAlreadyDoneRef.current = isAlreadyDone;
  });

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' && runningRef.current) {
        backgroundedRef.current = true;
      }
    });
    return () => sub.remove();
  }, []);

  const run = useCallback(
    async (ids: string[]): Promise<BatchResult> => {
      const queue = ids.slice(0, BATCH_CAP);
      const succeededIds: string[] = [];
      let reason: BatchStopReason = 'done';
      let error: string | undefined;

      backgroundedRef.current = false;
      runningRef.current = true;
      setRunning(true);
      setProgressLabel(`0 / ${queue.length}`);

      try {
        for (let index = 0; index < queue.length; index += 1) {
          if (backgroundedRef.current) {
            reason = 'backgrounded';
            break;
          }

          const id = queue[index];
          try {
            await operationRef.current(id);
            succeededIds.push(id);
          } catch (err) {
            if (isAlreadyDoneRef.current?.(err)) {
              succeededIds.push(id);
            } else if ((err as { isRateLimited?: boolean })?.isRateLimited) {
              reason = 'rateLimited';
              break;
            } else {
              if (!error) error = err instanceof Error ? err.message : String(err);
              reason = 'failed';
              logger.warn(`${logLabel} Item failed`, {
                error: err instanceof Error ? err.message : String(err),
              });
            }
          }

          setProgressLabel(`${index + 1} / ${queue.length}`);
        }
      } finally {
        runningRef.current = false;
        setRunning(false);
        setProgressLabel(null);
      }

      return { succeededIds, attempted: queue.length, reason, error };
    },
    [logLabel]
  );

  return { running, progressLabel, run };
}
