import axios, { type InternalAxiosRequestConfig } from 'axios';

declare module 'axios' {
  interface AxiosRequestConfig {
    /**
     * When true, the request interceptor will not attach the user's JWT.
     * Use for anonymous endpoints that must not be tied to a user account.
     */
    skipAuth?: boolean;
    sessionKeyProof?: boolean;
  }
}
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { logger } from '@/utils/logger';
import { SECURE_STORE_KEYS, STORAGE_KEYS } from '@/constants/StorageConfig';
import { SECURE_STORE_OPTIONS } from '@/utils/secureStoreOptions';
import { isNetworkError } from '@/utils/networkError';
import { getInstalledAppVersion } from '@/utils/appVersion';
import { getCurrentLocale } from '@/utils/i18n';
import {
  deleteSessionKey,
  ensureSessionKey,
  noteServerDate,
  proofFor,
  sessionKeyErrorKind,
  startSessionKey,
  type SessionKeyErrorKind,
} from '@/services/sessionKey';
import { Platform } from 'react-native';

// Mobile API key, sent as `x-api-key` on every request except the /app/config
// bootstrap. Trimmed so a stray newline in the EAS env var can't 401 every
// request — each of which the backend counts toward an IP ban.
const API_KEY = (
  ((Constants.expoConfig?.extra?.apiKey as string | undefined) ||
    process.env.EXPO_PUBLIC_API_KEY) ??
  ''
).trim();

interface RateLimitError extends Error {
  code: string;
  isRateLimited: boolean;
  /** Seconds until the backend accepts the request again, when it says so. */
  retryAfter?: number;
  originalError: unknown;
}

/** The parts of an axios error this module reads. */
interface HttpErrorLike {
  response?: {
    status?: number;
    data?: { code?: unknown; retryAfter?: unknown };
    headers?: Record<string, unknown>;
  };
}

// Host only — no /api path. The prefix is discovered at runtime via /app/config.
export const API_BASE_URL =
  Constants.expoConfig?.extra?.apiBaseUrl || process.env.EXPO_PUBLIC_API_BASE_URL;

// Bootstrap path that must NEVER be prefixed — it's how we discover the prefix.
const BOOTSTRAP_PATH = '/app/config';
const APP_PLATFORM = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : null;

// Mutable runtime prefix. Defaults to empty string for old-backend / new-app combos.
let apiPrefix = '';
// Tracks whether setApiPrefix has been called this session, so the warm-start
// hydration below can't overwrite a freshly-set value if it loses the race.
let prefixExplicitlySet = false;

function normalizePrefix(prefix: string | null | undefined): string {
  let value = (prefix ?? '').trim();
  if (!value) return '';
  if (!value.startsWith('/')) value = `/${value}`;
  let end = value.length;
  while (end > 0 && value[end - 1] === '/') end--;
  return value.slice(0, end);
}

export async function setApiPrefix(prefix: string): Promise<void> {
  const normalized = normalizePrefix(prefix);
  apiPrefix = normalized;
  prefixExplicitlySet = true;
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.API_PREFIX, normalized);
  } catch (error) {
    logger.warn('[API] Failed to persist apiPrefix', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

// Tracks whether a prefix from a previous launch was found in storage.
let prefixHydratedFromStorage = false;

// Best-effort warm-start hydration — loads persisted prefix before /app/config returns.
// VersionGate blocks most other API traffic until /app/config completes, but hydrating early
// is what lets the cold-start events fetch run alongside the bootstrap. The prefixExplicitlySet
// guard prevents an out-of-order resolution from overwriting a value just set by a fast
// bootstrap response.
export const apiPrefixReady: Promise<void> = (async () => {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEYS.API_PREFIX);
    if (stored !== null) {
      prefixHydratedFromStorage = true;
      if (!prefixExplicitlySet) {
        apiPrefix = normalizePrefix(stored);
      }
    }
  } catch {
    // best-effort; ignore
  }
})();

/**
 * True once the prefix is known — hydrated from a previous launch, or set by
 * /app/config this session. Callers that issue a request before the bootstrap
 * completes use this to tell a warm start (safe: reuse last launch's prefix)
 * from a first-ever launch (unknown path — wait for /app/config instead).
 * Await `apiPrefixReady` first, or this reports false simply because the read
 * hasn't finished.
 *
 * A stored empty string counts as known: only version.service writes this key,
 * and only after /app/config answered, so '' means "this backend takes no
 * prefix" — never an un-discovered placeholder.
 */
export function hasKnownApiPrefix(): boolean {
  return prefixHydratedFromStorage || prefixExplicitlySet;
}

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000,
});

/**
 * The app's language (en, fr or nl), for the backend's notices and reset mail. Read per
 * request so a language change applies at once. The header is optional, so failing to read
 * it must never stop a request.
 */
export function appLanguage(): string | undefined {
  try {
    return getCurrentLocale();
  } catch (error) {
    logger.warn('[API] Could not read the app language', {
      error: error instanceof Error ? error.message : String(error),
    });
    return undefined;
  }
}

function isBootstrapPath(url: string | undefined): boolean {
  return (url ?? '').split('?')[0] === BOOTSTRAP_PATH;
}

// Returns the baseURL the request should resolve against. The bootstrap path always uses
// the bare API_BASE_URL; everything else gets the dynamic prefix appended. Setting baseURL
// (instead of mutating config.url) keeps the interceptor idempotent on retries — important
// because the response interceptor calls api(originalRequest) after refreshing tokens, and
// mutating the URL there would double-prefix it.
function resolveBaseUrl(url: string | undefined): string | undefined {
  if (isBootstrapPath(url) || !apiPrefix) return API_BASE_URL;
  return `${API_BASE_URL}${apiPrefix}`;
}

function requestUrl(config: { baseURL?: string; url?: string }): string {
  const url = config.url ?? '';
  if (/^[a-z][a-z\d+\-.]*:\/\//i.test(url) || !config.baseURL) return url;
  return url ? `${config.baseURL.replace(/\/+$/, '')}/${url.replace(/^\/+/, '')}` : config.baseURL;
}

async function attachSessionKeyProof(config: InternalAxiosRequestConfig): Promise<void> {
  const accessToken = bearerToken(config);
  const proof =
    accessToken || config.sessionKeyProof === true
      ? await proofFor(config.method, requestUrl(config), accessToken)
      : null;
  if (proof) {
    config.headers.DPoP = proof;
  } else {
    delete config.headers.DPoP;
  }
}

// Requests can opt out of the Bearer token by setting `skipAuth: true` on the
// axios config — used by anonymous endpoints (e.g. view counter) so the JWT
// never travels with calls that should not be tied to a user.
api.interceptors.request.use(
  async (config) => {
    const skipAuth = (config as { skipAuth?: boolean }).skipAuth === true;
    if (!skipAuth && !isBootstrapPath(config.url)) {
      const token = await SecureStore.getItemAsync(SECURE_STORE_KEYS.ACCESS_TOKEN);
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }

    // The backend measures adoption by app version (it drives the force-update
    // floor), so attach it to every request, including the bootstrap.
    const appVersion = getInstalledAppVersion();
    if (appVersion) {
      config.headers['X-App-Version'] = appVersion;
    }
    if (APP_PLATFORM) {
      config.headers['X-App-Platform'] = APP_PLATFORM;
    }

    // Without it the backend writes its sign-in notices and reset mail in French.
    const language = appLanguage();
    if (language && !config.headers['Accept-Language']) {
      config.headers['Accept-Language'] = language;
    }

    // /app/config is served without a credential, so the version gate and
    // maintenance mode keep working even if a build ships a bad key.
    if (API_KEY && !isBootstrapPath(config.url)) {
      config.headers['x-api-key'] = API_KEY;
    }

    config.baseURL = resolveBaseUrl(config.url);
    await attachSessionKeyProof(config);
    logger.debug(`[API] Request: ${config.method?.toUpperCase()} ${config.baseURL}${config.url}`);
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

/**
 * Why a session ended, so the alert can say so. `undefined` means it simply expired.
 * `unreachable`: the refresh never got an answer (no response, a timeout or a 5xx, after its
 * retries). The session still ends, since the backend may have rotated the token, but nothing
 * says the user's data should go, so the device keeps it.
 */
export type SessionEndReason =
  'token_reuse' | 'session_replaced' | 'account_disabled' | 'unreachable' | 'key_lost';

let tokenExpirationCallback: ((reason?: SessionEndReason) => void) | null = null;

export const setTokenExpirationCallback = (callback: (reason?: SessionEndReason) => void) => {
  tokenExpirationCallback = callback;
};

/**
 * 401 codes that end the session whatever the request was. The login-security codes (MFA_*,
 * REAUTH_REQUIRED, ACCOUNT_DISABLED, see types/auth.types.ts) must never join: screens explain
 * those, and a force-logout would wipe local data and leave the sign-in screen waiting.
 */
export const FORCE_LOGOUT_CODES: readonly string[] = [
  'INVALID_TOKEN',
  'REFRESH_TOKEN_EXPIRED',
  'TOKEN_REUSE_DETECTED',
  'SESSION_INVALID',
  'REFRESH_TOKEN_REVOKED',
  'SESSION_EXPIRED',
  'INVALID_REFRESH_TOKEN',
  'SESSION_REPLACED',
];

function sessionEndReason(code: unknown): SessionEndReason | undefined {
  switch (code) {
    case 'TOKEN_REUSE_DETECTED':
      return 'token_reuse';
    case 'SESSION_REPLACED':
      return 'session_replaced';
    case 'ACCOUNT_DISABLED':
      return 'account_disabled';
    default:
      return undefined;
  }
}

// Several in-flight requests can fail together when a session dies; only the first may wipe
// local data and raise the alert. A new session re-arms it (markSessionActive).
let sessionEnded = false;

/** Call once a new session's tokens are stored, so its own end is reported again. */
export function markSessionActive(): void {
  sessionEnded = false;
}

async function endSession(reason: SessionEndReason | undefined): Promise<void> {
  await SecureStore.deleteItemAsync(SECURE_STORE_KEYS.ACCESS_TOKEN);
  await SecureStore.deleteItemAsync(SECURE_STORE_KEYS.REFRESH_TOKEN);
  await SecureStore.deleteItemAsync(SECURE_STORE_KEYS.SESSION_ID);
  await deleteSessionKey();
  if (sessionEnded) return;
  sessionEnded = true;
  tokenExpirationCallback?.(reason);
}

/** The access token a request was sent with, or null for an anonymous request. */
function bearerToken(config: { headers?: Record<string, unknown> } | undefined): string | null {
  const header = config?.headers?.Authorization ?? config?.headers?.authorization;
  return typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : null;
}

// Rotation grace: the backend answers a replayed refresh token with the same new pair for
// 30 s (REFRESH_TOKEN_GRACE_PERIOD_SECONDS); after that, a replay revokes every session the
// user has. A refresh lost in transit is retried quickly, and never once that window may
// have closed: worst case 8 + 1 + 8 + 2 + 8 = 27 s, with no retry sent after 25 s.
const REFRESH_TIMEOUT_MS = 8_000;
const REFRESH_RETRY_DELAYS_MS = [1_000, 2_000];
const REFRESH_RETRY_DEADLINE_MS = 25_000;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** No response, a timeout or a 5xx: the backend may or may not have rotated the token. */
function isTransientRefreshFailure(error: unknown): boolean {
  const status = (error as HttpErrorLike)?.response?.status;
  return status === undefined || status >= 500;
}

// Posts the refresh with plain axios: the instance's interceptors would recurse if the
// refresh itself failed, so the API key, app version, platform and language are attached here.
async function requestTokenRefresh(refreshToken: string) {
  await ensureSessionKey(refreshToken);
  const url = `${API_BASE_URL}${apiPrefix}/auth/token/refresh`;
  const baseHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
  const appVersion = getInstalledAppVersion();
  if (appVersion) {
    baseHeaders['X-App-Version'] = appVersion;
  }
  if (APP_PLATFORM) {
    baseHeaders['X-App-Platform'] = APP_PLATFORM;
  }
  const language = appLanguage();
  if (language) {
    baseHeaders['Accept-Language'] = language;
  }
  if (API_KEY) {
    baseHeaders['x-api-key'] = API_KEY;
  }

  // Measured from the first send, not per attempt: iOS pauses timers in the background, so a
  // one-second delay can fire minutes later, long after the grace window.
  const startedAt = Date.now();
  let transientRetries = 0;
  let sessionKeyRetried = false;
  for (;;) {
    try {
      const headers = { ...baseHeaders };
      const proof = await proofFor('POST', url);
      if (proof) {
        headers.DPoP = proof;
      }
      const response = await axios.post(
        url,
        { refreshToken },
        { headers, timeout: REFRESH_TIMEOUT_MS }
      );
      noteServerDate(response?.headers);
      return response;
    } catch (error) {
      const httpError = error as HttpErrorLike;
      noteServerDate(httpError?.response?.headers);
      const keyError = sessionKeyErrorKind(httpError?.response?.data?.code);
      if (
        keyError &&
        keyError !== 'mismatch' &&
        !sessionKeyRetried &&
        Date.now() - startedAt <= REFRESH_RETRY_DEADLINE_MS
      ) {
        sessionKeyRetried = true;
        logger.warn('[API] Token refresh proof refused, retrying', {
          code: httpError.response?.data?.code,
        });
        continue;
      }
      const delay = REFRESH_RETRY_DELAYS_MS[transientRetries];
      if (delay === undefined || !isTransientRefreshFailure(error)) throw error;
      transientRetries++;
      await wait(delay);
      if (Date.now() - startedAt > REFRESH_RETRY_DEADLINE_MS) throw error;
      logger.warn('[API] Token refresh failed in transit, retrying', { attempt: transientRetries });
    }
  }
}

interface SessionKeyRequestConfig extends InternalAxiosRequestConfig {
  _sessionKeyRetry?: boolean;
  _sessionKeyUnbound?: boolean;
}

async function endSessionAndHold(reason: SessionEndReason): Promise<never> {
  await endSession(reason);
  return new Promise<never>(() => {});
}

async function answerSessionKeyError(
  request: SessionKeyRequestConfig,
  kind: SessionKeyErrorKind,
  error: unknown
): Promise<unknown> {
  const signedIn = bearerToken(request) !== null;
  if (signedIn && kind === 'mismatch') {
    return endSessionAndHold('key_lost');
  }
  if (!request._sessionKeyRetry) {
    request._sessionKeyRetry = true;
    if (!signedIn && kind === 'repair') {
      await startSessionKey();
    }
    return api(request);
  }
  if (signedIn && kind === 'repair') {
    return endSessionAndHold('key_lost');
  }
  if (kind === 'repair' && request.sessionKeyProof === true && !request._sessionKeyUnbound) {
    request._sessionKeyUnbound = true;
    request.sessionKeyProof = false;
    await deleteSessionKey();
    return api(request);
  }
  return Promise.reject(error);
}

// ACCOUNT_LOCKED (sign-in) and MFA_LOCKED (second step) keep their own code, so the screen can
// show the lockout and its wait instead of the generic rate-limit copy.
const LOCKOUT_CODES: readonly string[] = ['ACCOUNT_LOCKED', 'MFA_LOCKED'];

function retryAfterSeconds(error: HttpErrorLike): number | undefined {
  const fromBody = Number(error.response?.data?.retryAfter);
  if (Number.isFinite(fromBody) && fromBody > 0) return fromBody;
  const fromHeader = Number(error.response?.headers?.['retry-after']);
  return Number.isFinite(fromHeader) && fromHeader > 0 ? fromHeader : undefined;
}

// Rejected without `.response`: service catches must check `code` / `isRateLimited` first.
function toRateLimitError(error: unknown): RateLimitError {
  const httpError = (error ?? {}) as HttpErrorLike;
  const backendCode = httpError.response?.data?.code;
  return Object.assign(new Error('Too many requests. Please wait a moment and try again.'), {
    code:
      typeof backendCode === 'string' && LOCKOUT_CODES.includes(backendCode)
        ? backendCode
        : 'RATE_LIMIT_EXCEEDED',
    isRateLimited: true,
    retryAfter: retryAfterSeconds(httpError),
    originalError: error,
  });
}

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: any) => void;
}> = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token!);
    }
  });
  failedQueue = [];
};

api.interceptors.response.use(
  (response) => {
    noteServerDate(response?.headers);
    return response;
  },
  async (error) => {
    const originalRequest = error.config;
    noteServerDate(error?.response?.headers);

    // Network errors (no response, DNS, timeout) are transient — log at warn.
    // HTTP error responses from the server (4xx/5xx) get error-level logging
    // because they typically indicate something the client needs to investigate.
    const logAtLevel = isNetworkError(error) ? logger.warn : logger.error;
    // The code only, never the body: a second-step answer carries a challenge id or a setup
    // token, which is enough to finish someone's sign-in.
    logAtLevel(
      `[API] Response Error: ${error.config?.method?.toUpperCase()} ${error.config?.url}`,
      {
        status: error.response?.status,
        code: error.response?.data?.code,
        message: error.message,
      }
    );

    if (error.response?.status === 401) {
      const errorCode = error.response?.data?.code;

      const sessionKeyError = sessionKeyErrorKind(errorCode);
      if (sessionKeyError && originalRequest) {
        return answerSessionKeyError(originalRequest, sessionKeyError, error);
      }

      // INVALID_API_KEY / INSTALL_TOKEN_MISSING are never replayed: the backend
      // counts each one toward an IP ban, so they fall through to the reject.
      if (errorCode === 'TOKEN_EXPIRED' && !originalRequest._retry) {
        // Sent with an access token a refresh has already replaced: retry with the stored one
        // instead of rotating again. With 15-minute tokens, requests often straddle the expiry.
        const sentToken = bearerToken(originalRequest);
        if (sentToken && !isRefreshing) {
          const storedToken = await SecureStore.getItemAsync(SECURE_STORE_KEYS.ACCESS_TOKEN);
          if (storedToken && storedToken !== sentToken) {
            originalRequest._retry = true;
            originalRequest.headers.Authorization = `Bearer ${storedToken}`;
            return api(originalRequest);
          }
        }

        if (isRefreshing) {
          return new Promise((resolve, reject) => {
            failedQueue.push({ resolve, reject });
          })
            .then((token) => {
              originalRequest.headers.Authorization = `Bearer ${token}`;
              return api(originalRequest);
            })
            .catch((err) => Promise.reject(err));
        }

        originalRequest._retry = true;
        isRefreshing = true;

        let refreshToken: string | null = null;
        // Only a failure of the refresh request itself can be the network's.
        let refreshRequestFailed = false;
        try {
          refreshToken = await SecureStore.getItemAsync(SECURE_STORE_KEYS.REFRESH_TOKEN);

          if (!refreshToken) {
            throw new Error('No refresh token available');
          }

          const response = await requestTokenRefresh(refreshToken).catch((error: unknown) => {
            refreshRequestFailed = true;
            throw error;
          });

          const responseData = response?.data?.data;
          if (!responseData?.accessToken || !responseData?.refreshToken) {
            throw new Error('Invalid refresh token response');
          }

          const { accessToken, refreshToken: newRefreshToken } = responseData;

          // The refresh token first: if the app dies between the two writes, the next refresh
          // uses the new one. With the old one it would be a replay, and once the 30 s grace
          // has passed the backend ends every session of the account.
          await SecureStore.setItemAsync(
            SECURE_STORE_KEYS.REFRESH_TOKEN,
            newRefreshToken,
            SECURE_STORE_OPTIONS
          );
          await SecureStore.setItemAsync(
            SECURE_STORE_KEYS.ACCESS_TOKEN,
            accessToken,
            SECURE_STORE_OPTIONS
          );

          originalRequest.headers.Authorization = `Bearer ${accessToken}`;

          processQueue(null, accessToken);

          return api(originalRequest);
        } catch (refreshError: unknown) {
          // The backend rate-limits before it rotates, so the stored tokens are still good:
          // keep the session and let the requests fail like any other 429.
          if ((refreshError as HttpErrorLike)?.response?.status === 429) {
            const rateLimitError = toRateLimitError(refreshError);
            processQueue(rateLimitError);
            return Promise.reject(rateLimitError);
          }

          const refreshKeyError = sessionKeyErrorKind(
            (refreshError as HttpErrorLike)?.response?.data?.code
          );
          if (refreshKeyError === 'retry') {
            processQueue(refreshError);
            return Promise.reject(refreshError);
          }

          // Signed in again while this refresh was failing: the stored session is a newer one,
          // and ending it would sign that out too. These requests belong to the old session, so
          // they fail instead of being retried with the new one's tokens.
          const storedRefreshToken = await SecureStore.getItemAsync(
            SECURE_STORE_KEYS.REFRESH_TOKEN
          );
          if (storedRefreshToken && storedRefreshToken !== refreshToken) {
            processQueue(refreshError);
            return Promise.reject(refreshError);
          }

          // Clear queued requests without rejecting — the global handler will navigate away
          failedQueue = [];

          await endSession(
            refreshKeyError
              ? 'key_lost'
              : refreshRequestFailed && isTransientRefreshFailure(refreshError)
                ? 'unreachable'
                : sessionEndReason((refreshError as HttpErrorLike)?.response?.data?.code)
          );

          // Return a never-settling promise to prevent error propagation to screens
          // The global handler navigates away, unmounting all callers
          return new Promise(() => {});
        } finally {
          isRefreshing = false;
        }
      }

      if (FORCE_LOGOUT_CODES.includes(errorCode)) {
        await endSession(sessionEndReason(errorCode));

        // Return a never-settling promise to prevent error propagation to screens
        // The global handler navigates away, unmounting all callers
        return new Promise(() => {});
      }
    }

    // Every authenticated route refuses a disabled account (public routes browse it as a
    // guest), so on a request made with the session's token the session is over. Without a
    // token (sign-in, second step, enrolment) the screen that asked explains it instead.
    if (
      error.response?.status === 403 &&
      error.response?.data?.code === 'ACCOUNT_DISABLED' &&
      bearerToken(originalRequest)
    ) {
      await endSession('account_disabled');
      return new Promise(() => {});
    }

    // Lockouts are keyed on the code as well as the status: ACCOUNT_LOCKED ships as 429 but is
    // registered as 403, so stay robust to either.
    const backendCode = error.response?.data?.code;
    if (
      error.response?.status === 429 ||
      backendCode === 'RATE_LIMIT_EXCEEDED' ||
      LOCKOUT_CODES.includes(backendCode)
    ) {
      const rateLimitError = toRateLimitError(error);

      logger.warn('[API] Rate limit exceeded', {
        url: error.config?.url,
        status: error.response?.status,
        code: rateLimitError.code,
      });

      return Promise.reject(rateLimitError);
    }

    return Promise.reject(error);
  }
);

export default api;
