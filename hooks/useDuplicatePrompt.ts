import { useCallback, useState } from 'react';
import { router } from 'expo-router';

import type { DuplicateEventModalProps } from '@/components/DuplicateEventModal';
import { DuplicateEventError } from '@/services/event.service';
import type { DuplicateSummary } from '@/types/event.types';
import { duplicateHref } from '@/utils/duplicateEvents';
import { assertOnlineOrAlert } from '@/utils/offlineGuard';

type DuplicateModalProps = Omit<DuplicateEventModalProps, 'mode' | 'locale'>;

export interface UseDuplicatePromptReturn<T> {
  capture: (error: unknown, context: T) => boolean;
  modalProps: (retry: (context: T) => void) => DuplicateModalProps;
}

export function useDuplicatePrompt<T = void>(options?: {
  isOffline?: boolean;
}): UseDuplicatePromptReturn<T> {
  const [prompt, setPrompt] = useState<{
    duplicates: DuplicateSummary[];
    canOverride: boolean;
    context: T;
  } | null>(null);

  const isOffline = options?.isOffline ?? false;

  const capture = useCallback((error: unknown, context: T): boolean => {
    if (!(error instanceof DuplicateEventError) || error.duplicates.length === 0) {
      return false;
    }
    setPrompt({ duplicates: error.duplicates, canOverride: error.canOverride, context });
    return true;
  }, []);

  const dismiss = useCallback(() => setPrompt(null), []);

  const openDuplicate = useCallback((duplicate: DuplicateSummary) => {
    setPrompt(null);
    router.push(duplicateHref(duplicate));
  }, []);

  const modalProps = useCallback(
    (retry: (context: T) => void): DuplicateModalProps => ({
      visible: prompt !== null,
      duplicates: prompt?.duplicates ?? [],
      canOverride: prompt?.canOverride ?? false,
      onDismiss: dismiss,
      onConfirm: () => {
        if (!assertOnlineOrAlert(isOffline)) return;
        if (!prompt) return;
        const { context } = prompt;
        setPrompt(null);
        retry(context);
      },
      onOpenDuplicate: openDuplicate,
    }),
    [prompt, dismiss, openDuplicate, isOffline]
  );

  return { capture, modalProps };
}
