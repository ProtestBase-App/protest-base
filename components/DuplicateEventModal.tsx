import React from 'react';
import { ScrollView, StyleSheet, TouchableOpacity } from 'react-native';

import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import ConfirmDialogShell from '@/components/ui/ConfirmDialogShell';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { BorderRadius, IconSizes, Spacing, Typography } from '@/constants/DesignTokens';
import { useColorScheme } from '@/hooks/useColorScheme';
import type { DuplicateSummary } from '@/types/event.types';
import {
  countDistinctDuplicates,
  duplicateKey,
  duplicateTitle,
  formatDuplicateMeta,
  formatDuplicateYourDate,
  relationshipMessageKey,
  relationshipOpenLabelKey,
} from '@/utils/duplicateEvents';
import { t } from '@/utils/i18n';
import { getThemeColors } from '@/utils/themeColors';

export type DuplicateEventMode = 'create' | 'publish';

export interface DuplicateEventModalProps {
  visible: boolean;
  mode: DuplicateEventMode;
  duplicates: DuplicateSummary[];
  canOverride: boolean;
  locale?: string;
  onDismiss: () => void;
  onConfirm: () => void;
  onOpenDuplicate: (duplicate: DuplicateSummary) => void;
}

export default function DuplicateEventModal({
  visible,
  mode,
  duplicates,
  canOverride,
  locale,
  onDismiss,
  onConfirm,
  onOpenDuplicate,
}: DuplicateEventModalProps) {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);

  const introKey = mode === 'publish' ? 'duplicates.publishIntro' : 'duplicates.createIntro';
  const titleKey = mode === 'publish' ? 'duplicates.publishTitle' : 'duplicates.createTitle';
  const confirmKey = mode === 'publish' ? 'duplicates.publishAnyway' : 'duplicates.createAnyway';

  return (
    <ConfirmDialogShell
      visible={visible}
      title={t(titleKey)}
      message={t(introKey, { count: countDistinctDuplicates(duplicates) })}
      dismissLabel={t('common.goBack')}
      onDismiss={onDismiss}
      confirmLabel={canOverride ? t(confirmKey) : undefined}
      onConfirm={canOverride ? onConfirm : undefined}
      testID="duplicate-dialog"
    >
      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      >
        {duplicates.map((duplicate) => {
          const meta = formatDuplicateMeta(duplicate, locale);
          const yourDate = formatDuplicateYourDate(duplicate, locale);
          return (
            <ThemedView
              key={duplicateKey(duplicate)}
              style={[
                styles.match,
                {
                  backgroundColor: themeColors.cardBackground,
                  borderColor: themeColors.cardBorder,
                },
              ]}
            >
              <ThemedText style={styles.matchTitle} numberOfLines={2}>
                {duplicateTitle(duplicate)}
              </ThemedText>
              {!!meta && (
                <ThemedText style={[styles.matchMeta, { color: themeColors.secondaryText }]}>
                  {meta}
                </ThemedText>
              )}
              {!!yourDate && (
                <ThemedText style={[styles.matchYourDate, { color: themeColors.text }]}>
                  {yourDate}
                </ThemedText>
              )}
              <ThemedText style={[styles.matchWhy, { color: themeColors.subtleText }]}>
                {t(relationshipMessageKey(duplicate.relationship))}
              </ThemedText>

              <TouchableOpacity
                onPress={() => onOpenDuplicate(duplicate)}
                style={styles.openButton}
                accessibilityRole="button"
                accessibilityLabel={t('duplicates.accessibilityOpen', {
                  title: duplicateTitle(duplicate),
                })}
                accessibilityHint={t('a11y.hints.openEvent')}
              >
                <ThemedText style={[styles.openButtonText, { color: themeColors.link }]}>
                  {t(relationshipOpenLabelKey(duplicate.relationship))}
                </ThemedText>
                <IconSymbol name="chevron.right" size={IconSizes.sm} color={themeColors.link} />
              </TouchableOpacity>
            </ThemedView>
          );
        })}
      </ScrollView>

      {!canOverride && (
        <ThemedText style={[styles.notOverridable, { color: themeColors.subtleText }]}>
          {t('duplicates.notOverridable')}
        </ThemedText>
      )}
    </ConfirmDialogShell>
  );
}

const styles = StyleSheet.create({
  list: {
    maxHeight: 280,
  },
  listContent: {
    gap: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  match: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
  },
  matchTitle: {
    fontFamily: Typography.families.semiBold,
    fontSize: Typography.sizes.sm,
  },
  matchMeta: {
    fontFamily: Typography.families.regular,
    fontSize: Typography.sizes.xs,
    marginTop: 2,
  },
  matchYourDate: {
    fontFamily: Typography.families.medium,
    fontSize: Typography.sizes.xs,
    marginTop: 2,
  },
  matchWhy: {
    fontFamily: Typography.families.regular,
    fontSize: Typography.sizes.xs,
    lineHeight: 18,
    marginTop: Spacing.sm,
  },
  openButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.xs,
    marginTop: Spacing.sm,
  },
  openButtonText: {
    fontFamily: Typography.families.semiBold,
    fontSize: Typography.sizes.sm,
  },
  notOverridable: {
    fontFamily: Typography.families.regular,
    fontSize: Typography.sizes.xs,
    lineHeight: 18,
    marginTop: Spacing.md,
  },
});
