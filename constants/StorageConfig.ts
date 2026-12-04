/**
 * Storage Configuration Constants
 * Centralized configuration for local storage and draft-related values
 */

/**
 * Draft storage configuration
 */
export const DRAFT_CONFIG = {
  /** Time in milliseconds after which a draft expires (14 days) */
  EXPIRY_MS: 14 * 24 * 60 * 60 * 1000,

  /** Auto-save debounce delay in milliseconds */
  AUTO_SAVE_DEBOUNCE_MS: 500,

  /** Number of consecutive save failures before showing a warning */
  SAVE_FAILURE_THRESHOLD: 3,
} as const;

/**
 * Storage keys used throughout the app.
 *
 * SAVED_EVENT_IDS / LIKED_EVENT_IDS / FOLLOWED_ORG_IDS are kept here for the
 * one-shot AsyncStorage→SecureStore migration in `secureListStorage.readList`
 * and as defense-in-depth in `clearAllUserData`. New writes go to the
 * SECURE_LIST_KEYS namespace below.
 */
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
  // The account the user data above belongs to. A sign-out the network forced keeps that data,
  // so the next sign-in by someone else must clear it first (localStorageService.claimLocalData).
  LOCAL_DATA_OWNER: 'localDataOwner',
  // Public events snapshot for stale-while-revalidate cold-start paint. Like
  // HOME_AREA below, it holds only public data (explore/maps/calendar work
  // logged-out), so it is deliberately NOT in USER_DATA_KEYS and survives logout.
  EVENTS_CACHE: 'eventsCache',
  // Public organization listing snapshot. Fetched lazily (first filter sheet or
  // event form), then served from disk so later launches paint the dropdowns
  // without a network walk. Public data like EVENTS_CACHE above, so deliberately
  // NOT in USER_DATA_KEYS — it survives logout.
  ORGANIZATIONS_CACHE: 'organizationsCache',
  ORGANIZATIONS_CACHE_TIMESTAMP: 'organizationsCacheTimestamp',
  API_PREFIX: 'apiPrefix',
  HOME_VIEW_PREFERENCE: 'homeViewPreference',
  NOTIFICATION_PERMISSION_REQUESTED: 'notificationPermissionRequested',
  // Manually-chosen "home area" administrative token (e.g. m:be:7500) for the
  // privacy-clean "near me" feature. Deliberately NOT in USER_DATA_KEYS below:
  // it's an anonymous device preference that should survive logout and stay
  // usable for logged-out browsers (explore/maps are public).
  HOME_AREA: 'homeArea',
  // One-shot flag: the drafts list teaches its swipe actions by animating the
  // first row open once per install (the rows have no visible buttons). An
  // anonymous UI preference, so deliberately NOT in USER_DATA_KEYS.
  DRAFT_SWIPE_HINT_SEEN: 'draftSwipeHintSeen',
  ROOTED_NOTICE_DISMISSED: 'rootedNoticeDismissed',
} as const;

/**
 * Secure store keys for sensitive data (expo-secure-store)
 */
export const SECURE_STORE_KEYS = {
  ACCESS_TOKEN: 'access_token',
  REFRESH_TOKEN: 'refresh_token',
  SESSION_ID: 'session_id',
  // An authenticator setup demanded at sign-in, kept so it survives the app being closed while
  // the user is in their authenticator app. The token it holds lives 15 minutes at most.
  PENDING_MFA_ENROLLMENT: 'pending_mfa_enrollment',
} as const;

/**
 * SecureStore base keys for encrypted list storage. Each list is stored either
 * as a single JSON value at the base key, or chunked as `${base}.0..N-1` with a
 * manifest `{ __chunks: N }` at the base key when the JSON payload exceeds the
 * SecureStore per-value limit. Chunking is handled transparently by
 * `services/secureListStorage`.
 *
 * NOTE: SecureStore restricts key characters to alphanumeric, `.`, `-`, `_`.
 * Do not introduce keys with `:` or other punctuation.
 */
export const SECURE_LIST_KEYS = {
  SAVED_EVENT_IDS: 'securelist.savedEventIds',
  LIKED_EVENT_IDS: 'securelist.likedEventIds',
  FOLLOWED_ORG_IDS: 'securelist.followedOrgIds',
} as const;

export type DraftConfig = typeof DRAFT_CONFIG;
export type StorageKeys = typeof STORAGE_KEYS;
export type SecureStoreKeys = typeof SECURE_STORE_KEYS;
export type SecureListKeys = typeof SECURE_LIST_KEYS;
