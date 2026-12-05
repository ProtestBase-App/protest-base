import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  ReactNode,
} from 'react';
import {
  fetchFollowedOrgIdsLocally,
  writeFollowedOrgIdsLocally,
} from '@/services/localStorageService';
import {
  followOrganizationOnServer,
  unfollowOrganizationOnServer,
} from '@/services/engagement.service';
import { useGlobalContext } from '@/context/GlobalProvider';
import { logger } from '@/utils/logger';

interface FollowedOrgsContextType {
  followedOrgIds: string[];
  followOrganization: (organizationId: string) => Promise<number | null>;
  unfollowOrganization: (organizationId: string) => Promise<number | null>;
  isFollowing: (organizationId: string) => boolean;
  markOrganizationDeleted: (organizationId: string) => void;
  isKnownDeletedOrg: (organizationId: string) => boolean;
  loading: boolean;
}

const FollowedOrgsContext = createContext<FollowedOrgsContextType | undefined>(undefined);

export function FollowedOrgsProvider({ children }: { children: ReactNode }) {
  const { localDataGeneration } = useGlobalContext();
  const [followedOrgIds, setFollowedOrgIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const knownDeletedOrgIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let isMounted = true;
    void (async () => {
      try {
        const ids = await fetchFollowedOrgIdsLocally();
        if (isMounted) setFollowedOrgIds(ids);
      } catch (error) {
        logger.warn('[FollowedOrgs] Failed to load', {
          error: error instanceof Error ? error.message : String(error),
        });
        if (isMounted) setFollowedOrgIds([]);
      } finally {
        if (isMounted) setLoading(false);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  const generationRef = useRef(localDataGeneration);
  useEffect(() => {
    if (generationRef.current === localDataGeneration) return;
    generationRef.current = localDataGeneration;
    let isMounted = true;
    fetchFollowedOrgIdsLocally()
      .then((ids) => {
        if (isMounted) setFollowedOrgIds(ids);
      })
      .catch((error) => {
        logger.warn('[FollowedOrgs] Reload after a wipe failed', {
          error: error instanceof Error ? error.message : String(error),
        });
      });
    return () => {
      isMounted = false;
    };
  }, [localDataGeneration]);

  const persist = useCallback(async (ids: string[]) => {
    try {
      await writeFollowedOrgIdsLocally(ids);
    } catch (error) {
      logger.warn('[FollowedOrgs] Failed to persist', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }, []);

  const followOrganization = useCallback(
    async (organizationId: string): Promise<number | null> => {
      const previous = followedOrgIds;
      if (!previous.includes(organizationId)) {
        const next = [...previous, organizationId];
        setFollowedOrgIds(next);
        void persist(next);
      }
      try {
        return await followOrganizationOnServer(organizationId);
      } catch (error) {
        logger.warn('[FollowedOrgs] follow failed, rolling back', {
          organizationId,
          error: error instanceof Error ? error.message : String(error),
        });
        setFollowedOrgIds(previous);
        void persist(previous);
        return null;
      }
    },
    [followedOrgIds, persist]
  );

  const unfollowOrganization = useCallback(
    async (organizationId: string): Promise<number | null> => {
      const previous = followedOrgIds;
      const next = previous.filter((id) => id !== organizationId);
      setFollowedOrgIds(next);
      void persist(next);
      try {
        return await unfollowOrganizationOnServer(organizationId);
      } catch (error) {
        logger.warn('[FollowedOrgs] unfollow failed, rolling back', {
          organizationId,
          error: error instanceof Error ? error.message : String(error),
        });
        setFollowedOrgIds(previous);
        void persist(previous);
        return null;
      }
    },
    [followedOrgIds, persist]
  );

  const isFollowing = useCallback(
    (organizationId: string): boolean => followedOrgIds.includes(organizationId),
    [followedOrgIds]
  );

  const markOrganizationDeleted = useCallback(
    (organizationId: string): void => {
      knownDeletedOrgIdsRef.current.add(organizationId);
      if (!followedOrgIds.includes(organizationId)) return;
      const next = followedOrgIds.filter((id) => id !== organizationId);
      setFollowedOrgIds(next);
      void persist(next);
      logger.info('[FollowedOrgs] dropped follow for deleted organization', { organizationId });
    },
    [followedOrgIds, persist]
  );

  const isKnownDeletedOrg = useCallback(
    (organizationId: string): boolean => knownDeletedOrgIdsRef.current.has(organizationId),
    []
  );

  const value = useMemo<FollowedOrgsContextType>(
    () => ({
      followedOrgIds,
      followOrganization,
      unfollowOrganization,
      isFollowing,
      markOrganizationDeleted,
      isKnownDeletedOrg,
      loading,
    }),
    [
      followedOrgIds,
      followOrganization,
      unfollowOrganization,
      isFollowing,
      markOrganizationDeleted,
      isKnownDeletedOrg,
      loading,
    ]
  );

  return <FollowedOrgsContext.Provider value={value}>{children}</FollowedOrgsContext.Provider>;
}

export function useFollowedOrgs(): FollowedOrgsContextType {
  const context = useContext(FollowedOrgsContext);
  if (!context) {
    throw new Error('useFollowedOrgs must be used within a FollowedOrgsProvider');
  }
  return context;
}
