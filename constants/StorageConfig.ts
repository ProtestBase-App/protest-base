export const DRAFT_CONFIG = {
  EXPIRY_MS: 14 * 24 * 60 * 60 * 1000,

  AUTO_SAVE_DEBOUNCE_MS: 500,

  SAVE_FAILURE_THRESHOLD: 3,
} as const;

export const STORAGE_KEYS = {
  SAVED_EVENT_IDS: 'savedEventIds',
  LIKED_EVENT_IDS: 'likedEventIds',
  FOLLOWED_ORG_IDS: 'followedOrgIds',
  EVENT_DRAFT: 'eventDraft',
  TEMPLATE_DRAFT: 'templateDraft',
  SELECTED_ORGANIZATION_ID: 'selectedOrganizationId',
  PAST_EVENTS_CACHE: 'pastEventsCache',
  PAST_EVENTS_CACHE_TIMESTAMP: 'pastEventsCacheTimestamp',
  TEMPLATES_CACHE: 'templatesCache',
  TEMPLATES_CACHE_TIMESTAMP: 'templatesCacheTimestamp',
  USER_EVENT_COUNTS: 'userEventCounts',
  LOCAL_DATA_OWNER: 'localDataOwner',
  EVENTS_CACHE: 'eventsCache',
  ORGANIZATIONS_CACHE: 'organizationsCache',
  ORGANIZATIONS_CACHE_TIMESTAMP: 'organizationsCacheTimestamp',
  API_PREFIX: 'apiPrefix',
  HOME_VIEW_PREFERENCE: 'homeViewPreference',
  NOTIFICATION_PERMISSION_REQUESTED: 'notificationPermissionRequested',
  HOME_AREA: 'homeArea',
  DRAFT_SWIPE_HINT_SEEN: 'draftSwipeHintSeen',
  ROOTED_NOTICE_DISMISSED: 'rootedNoticeDismissed',
} as const;

export const SECURE_STORE_KEYS = {
  ACCESS_TOKEN: 'access_token',
  REFRESH_TOKEN: 'refresh_token',
  SESSION_ID: 'session_id',
  PENDING_MFA_ENROLLMENT: 'pending_mfa_enrollment',
} as const;

export const SECURE_LIST_KEYS = {
  SAVED_EVENT_IDS: 'securelist.savedEventIds',
  LIKED_EVENT_IDS: 'securelist.likedEventIds',
  FOLLOWED_ORG_IDS: 'securelist.followedOrgIds',
} as const;

export type DraftConfig = typeof DRAFT_CONFIG;
export type StorageKeys = typeof STORAGE_KEYS;
export type SecureStoreKeys = typeof SECURE_STORE_KEYS;
export type SecureListKeys = typeof SECURE_LIST_KEYS;
