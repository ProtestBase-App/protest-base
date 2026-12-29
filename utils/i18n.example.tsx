import React from 'react';
import { View, Text } from 'react-native';
import { t, tScope, tPlural, getCurrentLocale, getDeviceLocale } from '@/utils/i18n';

export function WelcomeMessage() {
  return (
    <View>
      <Text>{t('common.welcome')}</Text>
      <Text>{t('common.subtitle')}</Text>
    </View>
  );
}

export function UserGreeting({ userName }: { userName: string }) {
  return <Text>{t('auth.greeting', { name: userName })}</Text>;
}

export function AuthForm() {
  return (
    <View>
      <Text>{tScope('auth', 'signIn')}</Text>
      <Text>{tScope('auth', 'email')}</Text>
      <Text>{tScope('auth', 'password')}</Text>
    </View>
  );
}

export function EventCounter({ count }: { count: number }) {
  return (
    <View>
      <Text>{tPlural('events.count', count)}</Text>
      <Text>{tPlural('events.saved', count, { type: 'protest' })}</Text>
    </View>
  );
}

export function LocaleInfo() {
  const currentLocale = getCurrentLocale();
  const deviceLocale = getDeviceLocale();

  return (
    <View>
      <Text>Current: {currentLocale}</Text>
      <Text>Device: {deviceLocale}</Text>
    </View>
  );
}

export function LocalizedContent() {
  const locale = getCurrentLocale();

  return (
    <View>
      {locale === 'nl' && <Text>{t('regional.belgium.info')}</Text>}
      {locale === 'fr' && <Text>{t('regional.france.info')}</Text>}
      <Text>{t('common.fallback')}</Text>
    </View>
  );
}

export function EventDate({ date }: { date: Date }) {
  const locale = getCurrentLocale();

  return (
    <Text>
      {t('events.dateLabel')}: {date.toLocaleDateString(locale)}
    </Text>
  );
}

export function ErrorDisplay({ errorKey }: { errorKey: string }) {
  const errorMessage = t(`errors.${errorKey}`);

  return <Text style={{ color: 'red' }}>{errorMessage}</Text>;
}
