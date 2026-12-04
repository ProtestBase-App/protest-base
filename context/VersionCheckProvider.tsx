/**
 * Version Check Provider
 *
 * Orchestrates app version checking on launch and provides state
 * for blocking screens and update prompts.
 *
 * Must be placed OUTSIDE GlobalProvider in the component tree
 * to ensure version check happens BEFORE authentication.
 */

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from 'react';
import { checkAppVersion, openUpdateUrl } from '@/services/version.service';
import { VersionCheckResult } from '@/types/appConfig.types';

/**
 * Context value type extending VersionCheckResult with actions
 */
interface VersionCheckContextType extends VersionCheckResult {
  /** Whether the version check is in progress */
  isLoading: boolean;
  /** Dismiss the update prompt modal */
  dismissUpdatePrompt: () => void;
  /** Open the store URL for updates */
  openStore: () => void;
  /** Retry the version check (e.g., from maintenance screen) */
  retryCheck: () => Promise<void>;
  refreshConfig: () => Promise<void>;
}

const VersionCheckContext = createContext<VersionCheckContextType | undefined>(undefined);

/**
 * Hook to access version check state and actions
 *
 * @throws Error if used outside VersionCheckProvider
 */
export function useVersionCheck(): VersionCheckContextType {
  const context = useContext(VersionCheckContext);
  if (!context) {
    throw new Error('useVersionCheck must be used within VersionCheckProvider');
  }
  return context;
}

/**
 * Whether recurring events are on for this launch.
 *
 * Fails closed, and unlike useVersionCheck it does not throw outside the provider,
 * so anything that renders a badge can ask without a provider around it.
 */
export function useRecurringEventsEnabled(): boolean {
  return useContext(VersionCheckContext)?.features.recurringEvents === true;
}

/** Whether the backend takes a draft with no description or start time. Fails closed. */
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

/**
 * Provider component for version checking
 *
 * Performs version check on mount and exposes state/actions to children.
 */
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

  /**
   * Perform the version check
   */
  const performCheck = useCallback(async () => {
    setIsLoading(true);
    try {
      const checkResult = await checkAppVersion();
      setResult(checkResult);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Check version on mount
  useEffect(() => {
    void performCheck();
  }, [performCheck]);

  /**
   * Dismiss the dismissible update prompt
   */
  const dismissUpdatePrompt = useCallback(() => {
    setResult((prev) => ({
      ...prev,
      showDismissibleUpdatePrompt: false,
    }));
  }, []);

  /**
   * Open the store URL for the current platform
   */
  const openStore = useCallback(() => {
    openUpdateUrl(result.updateUrl);
  }, [result.updateUrl]);

  /**
   * Retry the version check (useful for maintenance screen retry button)
   */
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
