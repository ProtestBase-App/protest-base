export const NOTIFICATION_CHANNEL_ID = 'saved-events';

export const NOTIFICATION_CATEGORIES = {
  EVENT_TODAY: 'eventToday',
  EVENTS_TODAY_DIGEST: 'eventsTodayDigest',
} as const;

export const NOTIFICATION_ACTIONS = {
  DIRECTIONS: 'directions',
  REMIND_1H: 'remind-1h',
  VIEW_EVENT: 'view-event',
  VIEW_AGENDA: 'view-agenda',
  REMIND_EACH_1H: 'remind-each-1h',
} as const;

export const NOTIFICATION_TYPES = {
  SAVED_DAY: 'savedDay',
  REMIND_1H: 'remind1h',
} as const;

export const SAVED_DAY_NOTIFICATION_PREFIX = 'saved-day-';
export const REMIND_1H_NOTIFICATION_PREFIX = 'remind-1h-';

export const NOTIFICATION_DELIVERY_HOUR = 8;
export const NOTIFICATION_DELIVERY_MINUTE = 30;

export const SAVED_DAY_MAX_SCHEDULED_DAYS = 30;

export const DIGEST_BODY_MAX_CHARS = 178;
