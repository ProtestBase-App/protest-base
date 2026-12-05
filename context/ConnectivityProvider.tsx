import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode } from 'react';
import { getNetworkStateAsync, useNetworkState, type NetworkState } from 'expo-network';

const OFFLINE_DEBOUNCE_MS = 1800;

const reportsOffline = ({ isConnected, isInternetReachable }: NetworkState) =>
  isConnected === false || isInternetReachable === false;

interface ConnectivityContextType {
  isOffline: boolean;
  isConnected: boolean | undefined;
  isInternetReachable: boolean | undefined;
}

const ConnectivityContext = createContext<ConnectivityContextType | undefined>(undefined);

interface ConnectivityProviderProps {
  children: ReactNode;
}

export function ConnectivityProvider({ children }: ConnectivityProviderProps) {
  const networkState = useNetworkState();
  const { isConnected, isInternetReachable } = networkState;

  const rawOffline = reportsOffline(networkState);

  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    if (!rawOffline) {
      setIsOffline(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const current = await getNetworkStateAsync().catch(() => networkState);
      if (!cancelled) setIsOffline(reportsOffline(current));
    }, OFFLINE_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [rawOffline, networkState]);

  const value = useMemo<ConnectivityContextType>(
    () => ({ isOffline, isConnected, isInternetReachable }),
    [isOffline, isConnected, isInternetReachable]
  );

  return <ConnectivityContext.Provider value={value}>{children}</ConnectivityContext.Provider>;
}

export function useConnectivity(): ConnectivityContextType {
  const context = useContext(ConnectivityContext);
  if (context === undefined) {
    throw new Error('useConnectivity must be used within a ConnectivityProvider');
  }
  return context;
}
