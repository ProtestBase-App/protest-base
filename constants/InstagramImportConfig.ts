export const INSTAGRAM_IMPORT = {
  startTimeoutMs: 25_000,
  firstPollDelayMs: 2_000,
  fastPollIntervalMs: 2_000,
  fastPollWindowMs: 40_000,
  slowPollIntervalMs: 5_000,
  giveUpAfterMs: 3 * 60_000,
  rateLimitRemainingFloor: 20,
  rateLimitFallbackSeconds: 5 * 60,
  featuresFreshMs: 60_000,
  maxOccurrences: 10,
  maxLinkLength: 2048,
} as const;
