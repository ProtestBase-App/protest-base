import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { INSTAGRAM_IMPORT } from '@/constants/InstagramImportConfig';
import { useGlobalContext } from '@/context/GlobalProvider';
import { getCurrentUser } from '@/services/auth.service';
import type { InstagramImportFeature } from '@/types/instagramImport.types';
import { logger } from '@/utils/logger';

export interface RefreshFeaturesOptions {
  force?: boolean;
}

interface UserFeaturesContextType {
  instagramImport: InstagramImportFeature | null;
  refreshFeatures: (options?: RefreshFeaturesOptions) => Promise<InstagramImportFeature | null>;
  markInstagramImportUnavailable: () => void;
}

interface FeaturesAnswer {
  userId: string;
  instagramImport: InstagramImportFeature | null;
  at: number | null;
}

interface FeaturesRequest {
  userId: string;
  request: Promise<InstagramImportFeature | null>;
}

const UserFeaturesContext = createContext<UserFeaturesContextType | undefined>(undefined);

export function readInstagramImportFeature(features: unknown): InstagramImportFeature | null {
  if (typeof features !== 'object' || features === null) return null;
  const value = (features as { instagramImport?: unknown }).instagramImport;
  return value === 'available' || value === 'temporarily_unavailable' ? value : null;
}

export function UserFeaturesProvider({ children }: { children: ReactNode }) {
  const { user, isLogged } = useGlobalContext();
  const userId = isLogged && user?.$id ? user.$id : null;
  const fromLaunch = userId ? readInstagramImportFeature(user?.features) : null;

  const [answer, setAnswer] = useState<FeaturesAnswer | null>(null);
  const answerRef = useRef<FeaturesAnswer | null>(null);
  const inFlightRef = useRef<FeaturesRequest | null>(null);
  const generationRef = useRef(0);

  const [answeredFor, setAnsweredFor] = useState(userId);
  if (answeredFor !== userId) {
    setAnsweredFor(userId);
    setAnswer(null);
  }

  const lastUserIdRef = useRef(userId);
  useEffect(() => {
    if (lastUserIdRef.current === userId) return;
    lastUserIdRef.current = userId;
    generationRef.current += 1;
    inFlightRef.current = null;
    answerRef.current = null;
  }, [userId]);

  const store = useCallback((next: FeaturesAnswer) => {
    answerRef.current = next;
    setAnswer(next);
  }, []);

  const refreshFeatures = useCallback(
    async ({ force = false }: RefreshFeaturesOptions = {}) => {
      if (!userId) return null;

      const lastKnown = () =>
        answerRef.current?.userId === userId ? answerRef.current.instagramImport : fromLaunch;

      const known = answerRef.current?.userId === userId ? answerRef.current : null;
      if (!force && known?.at != null && Date.now() - known.at < INSTAGRAM_IMPORT.featuresFreshMs) {
        return known.instagramImport;
      }
      if (inFlightRef.current?.userId === userId) return inFlightRef.current.request;

      const generation = generationRef.current;
      const load = async () => {
        try {
          const current = await getCurrentUser();
          if (generationRef.current !== generation) return lastKnown();
          const instagramImport =
            current?.$id === userId ? readInstagramImportFeature(current.features) : null;
          store({ userId, instagramImport, at: Date.now() });
          return instagramImport;
        } catch (error) {
          logger.warn('[UserFeatures] Could not refresh the features', {
            error: error instanceof Error ? error.message : String(error),
          });
          return lastKnown();
        }
      };
      const request: Promise<InstagramImportFeature | null> = load().finally(() => {
        if (inFlightRef.current?.request === request) inFlightRef.current = null;
      });
      inFlightRef.current = { userId, request };
      return request;
    },
    [userId, fromLaunch, store]
  );

  const markInstagramImportUnavailable = useCallback(() => {
    if (!userId) return;
    const current =
      answerRef.current?.userId === userId ? answerRef.current.instagramImport : fromLaunch;
    if (current === null) return;
    generationRef.current += 1;
    inFlightRef.current = null;
    store({ userId, instagramImport: 'temporarily_unavailable', at: null });
  }, [userId, fromLaunch, store]);

  const instagramImport = userId && answer?.userId === userId ? answer.instagramImport : fromLaunch;

  const value = useMemo<UserFeaturesContextType>(
    () => ({ instagramImport, refreshFeatures, markInstagramImportUnavailable }),
    [instagramImport, refreshFeatures, markInstagramImportUnavailable]
  );

  return <UserFeaturesContext.Provider value={value}>{children}</UserFeaturesContext.Provider>;
}

export function useUserFeatures(): UserFeaturesContextType {
  const context = useContext(UserFeaturesContext);
  if (!context) {
    throw new Error('useUserFeatures must be used within a UserFeaturesProvider');
  }
  return context;
}
