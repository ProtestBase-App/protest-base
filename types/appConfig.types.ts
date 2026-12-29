export interface AppConfigResponse {
  success: boolean;
  data: AppConfigData;
}

export interface AppConfigData {
  minimumVersion: {
    ios: string;
    android: string;
  };
  currentVersion: {
    ios: string;
    android: string;
  };
  updateUrl: {
    ios: string;
    android: string;
  };
  forceUpdate: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string | null;
  updateMessage: string | null;
  configVersion: number;
  apiPrefix?: string;
  features?: AppFeaturesResponse;
}

export interface AppFeaturesResponse extends Partial<Omit<AppFeatures, 'deviceChecksOff'>> {
  deviceChecksOff?: Partial<Record<'ios' | 'android', boolean>>;
}

export interface AppFeatures {
  recurringEvents: boolean;
  titleOnlyDrafts: boolean;
  passkeySignIn: boolean;
  mfa: boolean;
  passkeys: boolean;
  passkeysStandalone: boolean;
  deviceChecksOff: boolean;
}

export interface VersionCheckResult {
  canProceed: boolean;
  showMaintenanceScreen: boolean;
  showBlockingUpdateScreen: boolean;
  showDismissibleUpdatePrompt: boolean;
  showUpdateBadge: boolean;
  maintenanceMessage: string | null;
  updateMessage: string | null;
  updateUrl: string;
  features: AppFeatures;
}
