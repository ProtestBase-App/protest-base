import { Alert } from 'react-native';

import { DynamicRoutes } from '@/constants/Routes';
import type {
  DuplicateRelationship,
  DuplicateSummary,
  DuplicateWarningReport,
} from '@/types/event.types';
import { formatEventDateTimeLabel, isBelgiumMidnight } from '@/utils/eventFormatters';
import { t } from '@/utils/i18n';
import { formatOccurrenceDate } from '@/utils/recurrence';
import { compareStrings } from '@/utils/compareStrings';

export function duplicateHref(duplicate: DuplicateSummary) {
  return duplicate.status === 'draft'
    ? DynamicRoutes.draftEdit(duplicate.id)
    : DynamicRoutes.event(duplicate.id);
}

export function duplicateTitle(duplicate: DuplicateSummary): string {
  return duplicate.title?.trim() || t('drafts.untitled');
}

export function formatDuplicateWhen(
  duplicate: DuplicateSummary,
  locale: string = 'en'
): string | null {
  if (!duplicate.start_time) return null;
  if (Number.isNaN(new Date(duplicate.start_time).getTime())) return null;
  return formatEventDateTimeLabel(
    { start_time: duplicate.start_time, all_day: isBelgiumMidnight(duplicate.start_time) },
    locale
  );
}

export function formatDuplicateMeta(
  duplicate: DuplicateSummary,
  locale: string = 'en'
): string | null {
  const parts = [formatDuplicateWhen(duplicate, locale), duplicate.city?.trim() || null].filter(
    (part): part is string => !!part
  );
  return parts.length > 0 ? parts.join(' · ') : null;
}

export function duplicateKey(duplicate: DuplicateSummary): string {
  return `${duplicate.id}-${duplicate.occurrence_start_time ?? ''}`;
}

export function countDistinctDuplicates(duplicates: DuplicateSummary[]): number {
  return new Set(duplicates.map((duplicate) => duplicate.id)).size;
}

export function formatDuplicateYourDate(
  duplicate: DuplicateSummary,
  locale: string = 'en'
): string | null {
  const start = duplicate.occurrence_start_time;
  if (!start || Number.isNaN(new Date(start).getTime())) return null;
  return t('duplicates.yourDate', { date: formatOccurrenceDate(start, locale) });
}

export function relationshipMessageKey(relationship: DuplicateRelationship): string {
  switch (relationship) {
    case 'own':
      return 'duplicates.relationshipOwn';
    case 'co_organized':
      return 'duplicates.relationshipCoOrganized';
    default:
      return 'duplicates.relationshipOtherOrg';
  }
}

export function relationshipOpenLabelKey(relationship: DuplicateRelationship): string {
  return relationship === 'other_org' ? 'duplicates.view' : 'duplicates.open';
}

export function duplicateWarningNote(
  report: DuplicateWarningReport,
  locale: string = 'en'
): string | null {
  const matches = report.possibleDuplicates;
  if (!matches || matches.length === 0) return null;

  const first = matches[0];
  const distinct = countDistinctDuplicates(matches);
  const note =
    distinct === 1
      ? t('duplicates.warningNote', { title: duplicateTitle(first) })
      : t('duplicates.warningNoteMany', {
          title: duplicateTitle(first),
          count: distinct - 1,
        });

  const clashing = [
    ...new Set(
      matches
        .map((match) => match.occurrence_start_time)
        .filter((start): start is string => !!start && !Number.isNaN(new Date(start).getTime()))
    ),
  ].sort(compareStrings);
  if (clashing.length === 0) return note;
  const dates = clashing.map((start) => formatOccurrenceDate(start, locale)).join(', ');
  return `${note}\n${t('duplicates.clashingDates', { dates })}`;
}

export function alertWithDuplicateWarning(
  title: string,
  message: string,
  report: DuplicateWarningReport,
  onView: (duplicate: DuplicateSummary) => void,
  onClean?: () => void,
  locale?: string
): void {
  const note = duplicateWarningNote(report, locale);
  if (!note) {
    if (onClean) onClean();
    else Alert.alert(title, message);
    return;
  }

  const first = report.possibleDuplicates![0];
  Alert.alert(title, `${message}\n\n${note}`, [
    { text: t(relationshipOpenLabelKey(first.relationship)), onPress: () => onView(first) },
    { text: t('common.ok'), style: 'cancel' },
  ]);
}
