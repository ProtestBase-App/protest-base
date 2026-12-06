import AsyncStorage from '@react-native-async-storage/async-storage';
import { logger } from '@/utils/logger';
import { DRAFT_CONFIG, STORAGE_KEYS, SECURE_LIST_KEYS } from '@/constants/StorageConfig';
import { cancelAllSavedEventNotifications } from '@/services/notifications.service';
import { readList, writeList, clearList } from '@/services/secureListStorage';

const EVENT_DRAFT_KEY = STORAGE_KEYS.EVENT_DRAFT;

const ENDS_AT_FALLBACK_MS = 365 * 24 * 60 * 60 * 1000;

export interface SavedEntry {
  id: string;
  endsAt: number;
}

export interface LikedEntry {
  id: string;
  endsAt: number;
}

const USER_DATA_KEYS = [
  STORAGE_KEYS.SAVED_EVENT_IDS,
  STORAGE_KEYS.LIKED_EVENT_IDS,
  'rsvpedEventIds',
  STORAGE_KEYS.FOLLOWED_ORG_IDS,
  STORAGE_KEYS.EVENT_DRAFT,
  STORAGE_KEYS.TEMPLATE_DRAFT,
  STORAGE_KEYS.SELECTED_ORGANIZATION_ID,
  STORAGE_KEYS.PAST_EVENTS_CACHE,
  STORAGE_KEYS.PAST_EVENTS_CACHE_TIMESTAMP,
  STORAGE_KEYS.TEMPLATES_CACHE,
  STORAGE_KEYS.TEMPLATES_CACHE_TIMESTAMP,
  STORAGE_KEYS.USER_EVENT_COUNTS,
  STORAGE_KEYS.LOCAL_DATA_OWNER,
];

export const clearAllUserData = async (): Promise<void> => {
  try {
    await AsyncStorage.multiRemove(USER_DATA_KEYS);
  } catch (error: any) {
    logger.error('Failed to clear all user data from AsyncStorage', {
      errorMessage: error.message,
    });
  }
  await clearList(SECURE_LIST_KEYS.SAVED_EVENT_IDS);
  await clearList(SECURE_LIST_KEYS.LIKED_EVENT_IDS);
  await clearList(SECURE_LIST_KEYS.FOLLOWED_ORG_IDS);
  await cancelAllSavedEventNotifications();
};

export const claimLocalData = async (userId: string): Promise<boolean> => {
  let owner: string | null = null;
  try {
    owner = await AsyncStorage.getItem(STORAGE_KEYS.LOCAL_DATA_OWNER);
  } catch (error: any) {
    logger.warn('Failed to read the owner of the local user data', {
      errorMessage: error.message,
    });
  }
  const wipe = owner !== null && owner !== userId;
  if (wipe) await clearAllUserData();
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.LOCAL_DATA_OWNER, userId);
  } catch (error: any) {
    logger.warn('Failed to store the owner of the local user data', {
      errorMessage: error.message,
    });
  }
  return wipe;
};

function isLegacyStringArray(value: unknown[]): value is string[] {
  return value.length > 0 && typeof value[0] === 'string';
}

function upgradeStringIdsToEntries(ids: string[]): SavedEntry[] {
  const endsAt = Date.now() + ENDS_AT_FALLBACK_MS;
  return ids.map((id) => ({ id, endsAt }));
}

export const fetchSavedEntriesLocally = async (): Promise<SavedEntry[]> => {
  try {
    const raw = await readList<unknown>(
      SECURE_LIST_KEYS.SAVED_EVENT_IDS,
      STORAGE_KEYS.SAVED_EVENT_IDS
    );
    if (raw.length === 0) return [];
    if (isLegacyStringArray(raw)) {
      const upgraded = upgradeStringIdsToEntries(raw);
      try {
        await writeList(SECURE_LIST_KEYS.SAVED_EVENT_IDS, upgraded);
      } catch (writeError) {
        logger.warn('[localStorageService] Failed to persist upgraded saved entries', {
          error: writeError instanceof Error ? writeError.message : String(writeError),
        });
      }
      return upgraded;
    }
    return raw as SavedEntry[];
  } catch (error: any) {
    logger.error('Failed to fetch saved entries', { errorMessage: error.message });
    return [];
  }
};

export const writeSavedEntriesLocally = async (entries: SavedEntry[]): Promise<void> => {
  try {
    await writeList(SECURE_LIST_KEYS.SAVED_EVENT_IDS, entries);
  } catch (error: any) {
    logger.error('Failed to persist saved entries', { errorMessage: error.message });
    throw error;
  }
};

export const addSavedEntryLocally = async (entry: SavedEntry): Promise<void> => {
  const current = await fetchSavedEntriesLocally();
  if (current.some((e) => e.id === entry.id)) return;
  current.push(entry);
  await writeSavedEntriesLocally(current);
};

export const removeSavedIdLocally = async (id: string): Promise<void> => {
  const current = await fetchSavedEntriesLocally();
  const filtered = current.filter((e) => e.id !== id);
  if (filtered.length === current.length) return;
  await writeSavedEntriesLocally(filtered);
};

export const saveEventIdLocally = async (eventId: string, endsAt?: number): Promise<void> => {
  const resolvedEndsAt = endsAt ?? Date.now() + ENDS_AT_FALLBACK_MS;
  try {
    await addSavedEntryLocally({ id: eventId, endsAt: resolvedEndsAt });
  } catch (error: any) {
    logger.error('Failed to save event ID locally', {
      hasEventId: !!eventId,
      errorMessage: error.message,
    });
  }
};

export const fetchSavedEventIdsLocally = async (): Promise<string[]> => {
  const entries = await fetchSavedEntriesLocally();
  return entries.map((e) => e.id);
};

export const removeEventIdLocally = async (eventId: string): Promise<void> => {
  try {
    await removeSavedIdLocally(eventId);
  } catch (error: any) {
    logger.error('Failed to remove event ID locally', {
      hasEventId: !!eventId,
      errorMessage: error.message,
    });
  }
};

export const clearSavedEventIdsLocally = async (): Promise<void> => {
  await clearList(SECURE_LIST_KEYS.SAVED_EVENT_IDS);
};

export const fetchLikedEntriesLocally = async (): Promise<LikedEntry[]> => {
  try {
    const raw = await readList<unknown>(
      SECURE_LIST_KEYS.LIKED_EVENT_IDS,
      STORAGE_KEYS.LIKED_EVENT_IDS
    );
    if (raw.length === 0) return [];
    if (isLegacyStringArray(raw)) {
      const upgraded = upgradeStringIdsToEntries(raw);
      try {
        await writeList(SECURE_LIST_KEYS.LIKED_EVENT_IDS, upgraded);
      } catch (writeError) {
        logger.warn('[localStorageService] Failed to persist upgraded liked entries', {
          error: writeError instanceof Error ? writeError.message : String(writeError),
        });
      }
      return upgraded;
    }
    return raw as LikedEntry[];
  } catch (error: any) {
    logger.error('Failed to fetch liked entries', { errorMessage: error.message });
    return [];
  }
};

export const writeLikedEntriesLocally = async (entries: LikedEntry[]): Promise<void> => {
  try {
    await writeList(SECURE_LIST_KEYS.LIKED_EVENT_IDS, entries);
  } catch (error: any) {
    logger.error('Failed to persist liked entries', { errorMessage: error.message });
    throw error;
  }
};

export const addLikedEntryLocally = async (entry: LikedEntry): Promise<void> => {
  const current = await fetchLikedEntriesLocally();
  if (current.some((e) => e.id === entry.id)) return;
  current.push(entry);
  await writeLikedEntriesLocally(current);
};

export const removeLikedIdLocally = async (id: string): Promise<void> => {
  const current = await fetchLikedEntriesLocally();
  const filtered = current.filter((e) => e.id !== id);
  if (filtered.length === current.length) return;
  await writeLikedEntriesLocally(filtered);
};

export const fetchFollowedOrgIdsLocally = async (): Promise<string[]> => {
  try {
    const raw = await readList<unknown>(
      SECURE_LIST_KEYS.FOLLOWED_ORG_IDS,
      STORAGE_KEYS.FOLLOWED_ORG_IDS
    );
    return raw.filter((v): v is string => typeof v === 'string');
  } catch (error: any) {
    logger.error('Failed to fetch followed org IDs', { errorMessage: error.message });
    return [];
  }
};

export const writeFollowedOrgIdsLocally = async (ids: string[]): Promise<void> => {
  try {
    await writeList(SECURE_LIST_KEYS.FOLLOWED_ORG_IDS, ids);
  } catch (error: any) {
    logger.error('Failed to persist followed org IDs', { errorMessage: error.message });
    throw error;
  }
};

export const saveEventDraft = async (
  formData: any
): Promise<{ success: boolean; error?: string }> => {
  try {
    const draftData = {
      formData,
      savedAt: Date.now(),
    };
    await AsyncStorage.setItem(EVENT_DRAFT_KEY, JSON.stringify(draftData));
    return { success: true };
  } catch (error: any) {
    logger.error('Failed to save event draft', { errorMessage: error.message });
    return { success: false, error: error.message };
  }
};

export const getEventDraft = async (): Promise<{
  formData: any;
  savedAt: number;
} | null> => {
  try {
    const draftString = await AsyncStorage.getItem(EVENT_DRAFT_KEY);
    if (!draftString) {
      return null;
    }

    const draftData = JSON.parse(draftString);
    const now = Date.now();

    if (now - draftData.savedAt > DRAFT_CONFIG.EXPIRY_MS) {
      await clearEventDraft();
      return null;
    }

    return draftData;
  } catch (error: any) {
    logger.error('Failed to get event draft', { errorMessage: error.message });
    return null;
  }
};

export const clearEventDraft = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(EVENT_DRAFT_KEY);
  } catch (error: any) {
    logger.error('Failed to clear event draft', { errorMessage: error.message });
  }
};

export interface TemplateDraft {
  form: unknown;
  name: string;
  note: string;
  organizationId: string;
}

export const saveTemplateDraft = async (
  draft: TemplateDraft
): Promise<{ success: boolean; error?: string }> => {
  try {
    await AsyncStorage.setItem(
      STORAGE_KEYS.TEMPLATE_DRAFT,
      JSON.stringify({ draft, savedAt: Date.now() })
    );
    return { success: true };
  } catch (error: any) {
    logger.error('Failed to save template draft', { errorMessage: error.message });
    return { success: false, error: error.message };
  }
};

export const getTemplateDraft = async (): Promise<TemplateDraft | null> => {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEYS.TEMPLATE_DRAFT);
    if (!stored) return null;

    const { draft, savedAt } = JSON.parse(stored);
    if (Date.now() - savedAt > DRAFT_CONFIG.EXPIRY_MS) {
      await clearTemplateDraft();
      return null;
    }
    return draft;
  } catch (error: any) {
    logger.error('Failed to get template draft', { errorMessage: error.message });
    return null;
  }
};

export const clearTemplateDraft = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(STORAGE_KEYS.TEMPLATE_DRAFT);
  } catch (error: any) {
    logger.error('Failed to clear template draft', { errorMessage: error.message });
  }
};

export const hasEventDraft = async (): Promise<boolean> => {
  try {
    const draft = await getEventDraft();
    return draft !== null;
  } catch (error: any) {
    logger.error('Failed to check event draft', { errorMessage: error.message });
    return false;
  }
};

const HOME_AREA_KEY = STORAGE_KEYS.HOME_AREA;

export const setHomeArea = async (token: string): Promise<void> => {
  try {
    await AsyncStorage.setItem(HOME_AREA_KEY, token);
  } catch (error: any) {
    logger.error('Failed to save home area', { errorMessage: error.message });
  }
};

export const getHomeArea = async (): Promise<string | null> => {
  try {
    return await AsyncStorage.getItem(HOME_AREA_KEY);
  } catch (error: any) {
    logger.error('Failed to get home area', { errorMessage: error.message });
    return null;
  }
};

export const clearHomeArea = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(HOME_AREA_KEY);
  } catch (error: any) {
    logger.error('Failed to clear home area', { errorMessage: error.message });
  }
};
