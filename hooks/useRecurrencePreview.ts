import { useEffect, useState } from 'react';

import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { EventSeriesError, previewRecurrence } from '@/services/event.service';
import type { RecurrenceInput, RecurrencePreview } from '@/types/eventSeries.types';
import { logger } from '@/utils/logger';

const PREVIEW_DEBOUNCE_MS = 400;

export type RecurrencePreviewState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; preview: RecurrencePreview }
  | { status: 'refused'; error: EventSeriesError }
  | { status: 'unavailable' };

type PreviewAnswer = Exclude<RecurrencePreviewState, { status: 'idle' | 'loading' }>;

export function useRecurrencePreview(rule: RecurrenceInput | null): RecurrencePreviewState {
  const ruleKey = rule ? JSON.stringify(rule) : null;
  const debouncedKey = useDebouncedValue(ruleKey, PREVIEW_DEBOUNCE_MS);
  const [answer, setAnswer] = useState<{ key: string; state: PreviewAnswer } | null>(null);

  useEffect(() => {
    if (!debouncedKey) return;

    let cancelled = false;
    previewRecurrence(JSON.parse(debouncedKey) as RecurrenceInput)
      .then((preview) => {
        if (!cancelled) setAnswer({ key: debouncedKey, state: { status: 'ready', preview } });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof EventSeriesError) {
          setAnswer({ key: debouncedKey, state: { status: 'refused', error } });
        } else {
          logger.warn('[Recurrence] Preview unavailable', {
            error: error instanceof Error ? error.message : String(error),
          });
          setAnswer({ key: debouncedKey, state: { status: 'unavailable' } });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [debouncedKey]);

  if (!ruleKey) return { status: 'idle' };
  return answer?.key === ruleKey ? answer.state : { status: 'loading' };
}
