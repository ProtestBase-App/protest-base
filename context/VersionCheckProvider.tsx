import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from 'react';
import { Alert } from 'react-native';
import { checkAppVersion, openUpdateUrl } from '@/services/version.service';
import { VersionCheckResult } from '@/types/appConfig.types';
import { t } from '@/utils/i18n';

interface VersionCheckContextType extends VersionCheckResult {
  isLoading: boolean;
  dismissUpdatePrompt: () => void;
  openStore: () => Promise<void>;
  retryCheck: () => Promise<void>;
  refreshConfig: () => Promise<void>;
}

const VersionCheckContext = createContext<VersionCheckContextType | undefined>(undefined);

export function useVersionCheck(): VersionCheckContextType {
  const context = useContext(VersionCheckContext);
  if (!context) {
    throw new Error('useVersionCheck must be used within VersionCheckProvider');
  }
  return context;
}

export function useRecurringEventsEnabled(): boolean {
  return useContext(VersionCheckContext)?.features.recurringEvents === true;
}

export function useTitleOnlyDraftsEnabled(): boolean {
  return useContext(VersionCheckContext)?.features.titleOnlyDrafts === true;
}

export function usePasskeySignInEnabled(): boolean {
  return useContext(VersionCheckContext)?.features.passkeySignIn === true;
}

export function useMfaEnabled(): boolean {
  return useContext(VersionCheckContext)?.features.mfa === true;
}

export function usePasskeysEnabled(): boolean {
  return useContext(VersionCheckContext)?.features.passkeys === true;
}

export function usePasskeysStandalone(): boolean {
  return useContext(VersionCheckContext)?.features.passkeysStandalone === true;
}

export function useDeviceChecksOff(): boolean {
  return useContext(VersionCheckContext)?.features.deviceChecksOff === true;
}

interface VersionCheckProviderProps {
  children: ReactNode;
}

export function VersionCheckProvider({ children }: VersionCheckProviderProps): React.ReactElement {
  const [isLoading, setIsLoading] = useState(true);
  const [result, setResult] = useState<VersionCheckResult>({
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
  });

  const performCheck = useCallback(async () => {
    setIsLoading(true);
    try {
      const checkResult = await checkAppVersion();
      setResult(checkResult);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void performCheck();
  }, [performCheck]);

  const dismissUpdatePrompt = useCallback(() => {
    setResult((prev) => ({
      ...prev,
      showDismissibleUpdatePrompt: false,
    }));
  }, []);

  const openStore = useCallback(async () => {
    const opened = await openUpdateUrl(result.updateUrl);
    if (!opened) Alert.alert(t('version.storeError.title'), t('version.storeError.message'));
  }, [result.updateUrl]);

  const retryCheck = useCallback(async () => {
    await performCheck();
  }, [performCheck]);

  const refreshConfig = useCallback(async () => {
    setResult(await checkAppVersion());
  }, []);

  const value: VersionCheckContextType = {
    ...result,
    isLoading,
    dismissUpdatePrompt,
    openStore,
    retryCheck,
    refreshConfig,
  };

  return <VersionCheckContext.Provider value={value}>{children}</VersionCheckContext.Provider>;
}
