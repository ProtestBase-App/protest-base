export const DEFAULT_EVENT_DURATION_MS = 2 * 60 * 60 * 1000;

export const DEFAULT_EVENT_DURATION_HOURS = 2;

export const MAX_EVENT_LOOKBACK_MS = 20 * 24 * 60 * 60 * 1000;

export const MAX_EVENT_LOOKBACK_DAYS = 20;

export const MAX_EVENT_IMAGES = 5;

export const MAX_CO_ORGANIZERS = 10;

export const EVENT_TEXT_LIMITS = {
  title: 100,
  description: 8000,
  disclaimer: 500,
  helpDescription: 500,
  websiteUrl: 500,
} as const;

export const TEMPLATE_LIMITS = {
  name: 100,
  description: 200,
  eventData: 10000,
} as const;

export const CONFIDENCE_BANDS = { high: 80, medium: 50 } as const;
