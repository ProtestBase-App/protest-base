import React from 'react';

import SeriesScopeDialog from '@/components/SeriesScopeDialog';
import ConfirmDialogShell from '@/components/ui/ConfirmDialogShell';
import type { SeriesScope } from '@/types/eventSeries.types';
import { t } from '@/utils/i18n';

interface CancelEventModalProps {
  visible: boolean;
  onDismiss: () => void;
  onConfirm: (scope: SeriesScope) => Promise<void> | void;
  submitting?: boolean;
  inSeries?: boolean;
}

export default function CancelEventModal({
  visible,
  onDismiss,
  onConfirm,
  submitting,
  inSeries = false,
}: CancelEventModalProps) {
  if (inSeries) {
    return (
      <SeriesScopeDialog
        visible={visible}
        title={t('events.cancelConfirmTitle')}
        message={t('events.cancelConfirmMessage')}
        followingHint={t('series.dialogs.cancelFollowingHint')}
        dismissLabel={t('events.keepActive')}
        onDismiss={onDismiss}
        confirmLabel={t('events.cancelAction')}
        onConfirm={onConfirm}
        destructive
        submitting={submitting}
        testID="cancel-event-dialog"
      />
    );
  }

  return (
    <ConfirmDialogShell
      visible={visible}
      title={t('events.cancelConfirmTitle')}
      message={t('events.cancelConfirmMessage')}
      dismissLabel={t('events.keepActive')}
      onDismiss={onDismiss}
      confirmLabel={t('events.cancelAction')}
      onConfirm={() => {
        void onConfirm('only');
      }}
      destructive
      submitting={submitting}
      testID="cancel-event-dialog"
    />
  );
}
