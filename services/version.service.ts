import { Platform } from 'react-native';
import { logger } from '@/utils/logger';
import { openStoreUrlSafely } from '@/utils/urlSafety';
import semverValid from 'semver/functions/valid';
import semverLt from 'semver/functions/lt';
import api, { setApiPrefix } from './api';
import { AppConfigResponse, AppFeatures, VersionCheckResult } from '@/types/appConfig.types';
import { getInstalledAppVersion } from '@/utils/appVersion';

const FAIL_OPEN_RESULT: VersionCheckResult = {
  canProceed: true,
  showMaintenanceScreen: false,
  showBlockingUpdateScreen: false,
  showDismissibleUpdatePrompt: false,
  showUpdateBadge: false,
  maintenanceMessage: null,
  updateMessage: null,
  updateUrl: '',
  features: {
    recurringEvents: false,
    titleOnlyDrafts: false,
    passkeySignIn: false,
    mfa: false,
    passkeys: false,
    passkeysStandalone: false,
    deviceChecksOff: false,
  },
};

export async function checkAppVersion(): Promise<VersionCheckResult> {
  try {
    const response = await api.get<AppConfigResponse>('/app/config');

    if (!response.data.success) {
      logger.warn('[VersionService] App config returned success: false');
      return FAIL_OPEN_RESULT;
    }

    const data = response.data.data;

    await setApiPrefix(data.apiPrefix ?? '');

    const features: AppFeatures = {
      recurringEvents: data.features?.recurringEvents === true,
      titleOnlyDrafts: data.features?.titleOnlyDrafts === true,
      passkeySignIn: data.features?.passkeySignIn === true,
      mfa: data.features?.mfa === true,
      passkeys: data.features?.passkeys === true,
      passkeysStandalone: data.features?.passkeysStandalone === true,
      deviceChecksOff:
        (Platform.OS === 'ios' || Platform.OS === 'android') &&
        data.features?.deviceChecksOff?.[Platform.OS] === true,
    };

    const installedVersion = getInstalledAppVersion() ?? '0.0.0';
    const platform = Platform.OS;

    if (platform !== 'ios' && platform !== 'android') {
      logger.warn('[VersionService] Unsupported platform', { platform });
      return FAIL_OPEN_RESULT;
    }

    const minimumVersion = data.minimumVersion[platform];
    const currentVersion = data.currentVersion[platform];
    const updateUrl = data.updateUrl[platform];

    if (!semverValid(installedVersion)) {
      logger.warn('[VersionService] Invalid installed version', { installedVersion });
      return FAIL_OPEN_RESULT;
    }

    if (!semverValid(minimumVersion)) {
      logger.warn('[VersionService] Invalid minimum version from API', { minimumVersion });
      return FAIL_OPEN_RESULT;
    }

    if (data.maintenanceMode) {
      logger.info('[VersionService] App is in maintenance mode');
      return {
        canProceed: false,
        showMaintenanceScreen: true,
        showBlockingUpdateScreen: false,
        showDismissibleUpdatePrompt: false,
        showUpdateBadge: false,
        maintenanceMessage: data.maintenanceMessage,
        updateMessage: null,
        updateUrl: '',
        features,
      };
    }

    const isBelowMinimum = semverLt(installedVersion, minimumVersion);

    if (isBelowMinimum) {
      if (data.forceUpdate) {
        logger.info(
          `[VersionService] Force update required: ${installedVersion} < ${minimumVersion}`
        );
        return {
          canProceed: false,
          showMaintenanceScreen: false,
          showBlockingUpdateScreen: true,
          showDismissibleUpdatePrompt: false,
          showUpdateBadge: false,
          maintenanceMessage: null,
          updateMessage: data.updateMessage,
          updateUrl: updateUrl,
          features,
        };
      } else {
        logger.info(
          `[VersionService] Optional update available: ${installedVersion} < ${minimumVersion}`
        );
        return {
          canProceed: true,
          showMaintenanceScreen: false,
          showBlockingUpdateScreen: false,
          showDismissibleUpdatePrompt: true,
          showUpdateBadge: false,
          maintenanceMessage: null,
          updateMessage: data.updateMessage,
          updateUrl: updateUrl,
          features,
        };
      }
    }

    let hasAvailableUpdate = false;
    if (semverValid(currentVersion)) {
      hasAvailableUpdate = semverLt(installedVersion, currentVersion);
    }

    if (hasAvailableUpdate) {
      logger.info(`[VersionService] Update badge: ${installedVersion} < ${currentVersion}`);
    }

    return {
      canProceed: true,
      showMaintenanceScreen: false,
      showBlockingUpdateScreen: false,
      showDismissibleUpdatePrompt: false,
      showUpdateBadge: hasAvailableUpdate,
      maintenanceMessage: null,
      updateMessage: hasAvailableUpdate ? data.updateMessage : null,
      updateUrl: updateUrl,
      features,
    };
  } catch (error) {
    logger.error('[VersionService] Version check failed:', { error });
    return FAIL_OPEN_RESULT;
  }
}

export function openUpdateUrl(url: string): Promise<boolean> {
  return openStoreUrlSafely(url, 'version-update');
}
