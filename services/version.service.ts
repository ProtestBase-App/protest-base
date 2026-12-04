/**
 * App version check against backend configuration.
 *
 * Logic order (per backend spec):
 *   1. maintenanceMode → block
 *   2. installedVersion < minimumVersion → step 3
 *   3. forceUpdate → block or show dismissible prompt
 *   4. installedVersion < currentVersion → optional update badge
 *
 * Fail-open: if the API errors out, the user proceeds to the app.
 */

import { Platform } from 'react-native';
import { logger } from '@/utils/logger';
import { openStoreUrlSafely } from '@/utils/urlSafety';
// Import individual semver functions; importing the full package breaks Metro.
import semverValid from 'semver/functions/valid';
import semverLt from 'semver/functions/lt';
import api, { setApiPrefix } from './api';
import { AppConfigResponse, AppFeatures, VersionCheckResult } from '@/types/appConfig.types';
import { getInstalledAppVersion } from '@/utils/appVersion';

/** Default fail-open result — lets the user proceed when the API fails. */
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

/**
 * Checks app version against backend configuration.
 *
 * @returns VersionCheckResult indicating what UI to show
 */
export async function checkAppVersion(): Promise<VersionCheckResult> {
  try {
    // Credential-free bootstrap endpoint (no x-api-key); runs before any other request.
    const response = await api.get<AppConfigResponse>('/app/config');

    if (!response.data.success) {
      logger.warn('[VersionService] App config returned success: false');
      return FAIL_OPEN_RESULT;
    }

    const data = response.data.data;

    // Capture the dynamic API prefix so subsequent requests route correctly.
    // Empty-string default keeps an old-backend / new-app combo working.
    await setApiPrefix(data.apiPrefix ?? '');

    // Strictly true: a backend without `features`, or with anything else there, is off.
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

    // Maintenance mode has highest priority.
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
    // Fail-open: log and allow the user to proceed.
    logger.error('[VersionService] Version check failed:', { error });
    return FAIL_OPEN_RESULT;
  }
}

/**
 * Open the platform store URL for updates.
 *
 * The URL is server-supplied via the anonymous `/app/config` response, so it is
 * opened through `openStoreUrlSafely`, which only permits known App Store /
 * Play Store hosts and store-app schemes. This prevents a MITM that tampers
 * with `/app/config` (e.g. pairing `forceUpdate: true` with a phishing URL)
 * from redirecting a forced-update tap to an arbitrary web page.
 */
export function openUpdateUrl(url: string): void {
  void openStoreUrlSafely(url, 'version-update');
}
