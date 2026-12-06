export const API_LIMITS = {
  EVENTS_DEFAULT: 100,
  EVENTS_MAX: 500,
  TEMPLATES_DEFAULT: 100,
  PAST_EVENTS_DEFAULT: 100,
} as const;

export type ApiLimits = typeof API_LIMITS;
