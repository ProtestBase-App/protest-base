import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { checkDeviceIntegrityAsync } from '@/modules/device-integrity';
import { STORAGE_KEYS } from '@/constants/StorageConfig';
import type { DeviceIntegritySignals, DeviceIntegrityStatus } from '@/types/deviceIntegrity.types';
import { isProductionApp } from '@/utils/appEnvironment';
import { statusFromSignals } from '@/utils/deviceIntegrity';
import { logger } from '@/utils/logger';

export const DEVICE_RECHECK_INTERVAL_MS = 60_000;
export const DEVICE_CHECK_TIMEOUT_MS = 5_000;

function checkWithTimeout(): Promise<DeviceIntegritySignals> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error('The device check timed out')),
      DEVICE_CHECK_TIMEOUT_MS
    );
  });
  return Promise.race([checkDeviceIntegrityAsync(), timeout]).finally(() => clearTimeout(timer));
}

interface DeviceIntegrityContextType {
  status: DeviceIntegrityStatus;
  rootedNoticeVisible: boolean;
  recheck: () => Promise<void>;
  dismissRootedNotice: () => void;
}

const DeviceIntegrityContext = createContext<DeviceIntegrityContextType | undefined>(undefined);

export function DeviceIntegrityProvider({ children }: { children: ReactNode }) {
  const [enabled] = useState(isProductionApp);
  const [status, setStatus] = useState<DeviceIntegrityStatus>(enabled ? 'checking' : 'ok');
  const [noticeDismissed, setNoticeDismissed] = useState<boolean | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const recheck = useCallback(async () => {
    if (!enabled) return;
    try {
      const next = statusFromSignals(await checkWithTimeout());
      if (mountedRef.current) setStatus((previous) => (previous === next ? previous : next));
    } catch (error) {
      logger.warn('[DeviceIntegrity] Check failed, the app stays open', {
        error: error instanceof Error ? error.message : String(error),
      });
      if (mountedRef.current) {
        setStatus((previous) => (previous === 'checking' ? 'ok' : previous));
      }
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    void recheck();
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') void recheck();
    }, DEVICE_RECHECK_INTERVAL_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void recheck();
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [enabled, recheck]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEYS.ROOTED_NOTICE_DISMISSED)
      .then((value) => {
        if (!cancelled) setNoticeDismissed(value === '1');
      })
      .catch((error) => {
        logger.warn('[DeviceIntegrity] Could not read the rooted notice flag', {
          error: error instanceof Error ? error.message : String(error),
        });
        if (!cancelled) setNoticeDismissed(false);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  const dismissRootedNotice = useCallback(() => {
    setNoticeDismissed(true);
    AsyncStorage.setItem(STORAGE_KEYS.ROOTED_NOTICE_DISMISSED, '1').catch((error) =>
      logger.warn('[DeviceIntegrity] Could not save the rooted notice flag', {
        error: error instanceof Error ? error.message : String(error),
      })
    );
  }, []);

  const value = useMemo<DeviceIntegrityContextType>(
    () => ({
      status,
      rootedNoticeVisible: status === 'rooted' && noticeDismissed === false,
      recheck,
      dismissRootedNotice,
    }),
    [status, noticeDismissed, recheck, dismissRootedNotice]
  );

  return (
    <DeviceIntegrityContext.Provider value={value}>{children}</DeviceIntegrityContext.Provider>
  );
}

export function useDeviceIntegrity(): DeviceIntegrityContextType {
  const context = useContext(DeviceIntegrityContext);
  if (!context) {
    throw new Error('useDeviceIntegrity must be used within a DeviceIntegrityProvider');
  }
  return context;
}
