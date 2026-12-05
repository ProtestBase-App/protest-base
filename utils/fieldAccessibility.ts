import { Platform } from 'react-native';

import { t } from '@/utils/i18n';

export function fieldAccessibilityLabel(
  title: string | null,
  errorText?: string
): string | undefined {
  if (!title) return errorText;
  const required = title.endsWith('*');
  const name = required ? title.slice(0, -1).trimEnd() : title;
  if (errorText) return `${name}: ${errorText}`;
  return required ? `${name}, ${t('a11y.required')}` : name;
}

export function inputAccessibilityLabel(
  title: string | null,
  errorText?: string
): string | undefined {
  return Platform.OS === 'android' ? undefined : fieldAccessibilityLabel(title, errorText);
}
