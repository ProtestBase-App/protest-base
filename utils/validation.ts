import { t } from '@/utils/i18n';

export const isValidEmail = (email: string): boolean => {
  if (!email || typeof email !== 'string') {
    return false;
  }

  const trimmed = email.trim();

  const emailRegex =
    /^(([^<>()\[\]\\.,;:\s@"]+(\.[^<>()\[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/;

  const isValidLength = trimmed.length >= 5 && trimmed.length <= 254;

  const hasDomainExtension = /\.[a-zA-Z]{2,}$/.test(trimmed);

  return emailRegex.test(trimmed) && isValidLength && hasDomainExtension;
};

export const getEmailValidationError = (email: string): string | null => {
  if (!email || email.trim().length === 0) {
    return null;
  }

  if (!isValidEmail(email)) {
    return t('auth.invalidEmail');
  }

  return null;
};
