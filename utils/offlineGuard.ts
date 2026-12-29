import { Alert } from 'react-native';
import { t } from '@/utils/i18n';

export function assertOnlineOrAlert(isOffline: boolean): boolean {
  if (isOffline) {
    Alert.alert(t('common.error'), t('connectivity.actionUnavailableOffline'));
    return false;
  }
  return true;
}
