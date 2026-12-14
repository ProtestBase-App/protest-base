import axios, { type InternalAxiosRequestConfig } from 'axios';

declare module 'axios' {
  interface AxiosRequestConfig {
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
import { getCurrentLocale, t } from '@/utils/i18n';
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

const API_KEY = (
  ((Constants.expoConfig?.extra?.apiKey as string | undefined) ||
    process.env.EXPO_PUBLIC_API_KEY) ??
  ''
).trim();

interface RateLimitError extends Error {
  code: string;
  isRateLimited: boolean;
  retryAfter?: number;
  originalError: unknown;
}

interface HttpErrorLike {
  response?: {
    status?: number;
    data?: { code?: unknown; retryAfter?: unknown };
    headers?: Record<string, unknown>;
  };
}

export const API_BASE_URL =
  Constants.expoConfig?.extra?.apiBaseUrl || process.env.EXPO_PUBLIC_API_BASE_URL;

const BOOTSTRAP_PATH = '/app/config';
const APP_PLATFORM = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : null;

let apiPrefix = '';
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

let prefixHydratedFromStorage = false;

export const apiPrefixReady: Promise<void> = (async () => {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEYS.API_PREFIX);
    if (stored !== null) {
      prefixHydratedFromStorage = true;
      if (!prefixExplicitlySet) {
        apiPrefix = normalizePrefix(stored);
      }
    }
  } catch (error) {
    logger.warn('[API] Failed to read the stored apiPrefix', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
})();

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

api.interceptors.request.use(
  async (config) => {
    const skipAuth = (config as { skipAuth?: boolean }).skipAuth === true;
    if (!skipAuth && !isBootstrapPath(config.url)) {
      const token = await SecureStore.getItemAsync(SECURE_STORE_KEYS.ACCESS_TOKEN);
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }

    const appVersion = getInstalledAppVersion();
    if (appVersion) {
      config.headers['X-App-Version'] = appVersion;
    }
    if (APP_PLATFORM) {
      config.headers['X-App-Platform'] = APP_PLATFORM;
    }

    const language = appLanguage();
    if (language && !config.headers['Accept-Language']) {
      config.headers['Accept-Language'] = language;
    }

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

export type SessionEndReason =
  'token_reuse' | 'session_replaced' | 'account_disabled' | 'unreachable' | 'key_lost';

let tokenExpirationCallback: ((reason?: SessionEndReason) => void) | null = null;

export const setTokenExpirationCallback = (callback: (reason?: SessionEndReason) => void) => {
  tokenExpirationCallback = callback;
};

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

let sessionEnded = false;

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

function bearerToken(config: { headers?: Record<string, unknown> } | undefined): string | null {
  const header = config?.headers?.Authorization ?? config?.headers?.authorization;
  return typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : null;
}

const REFRESH_TIMEOUT_MS = 8_000;
const REFRESH_RETRY_DELAYS_MS = [1_000, 2_000];
const REFRESH_RETRY_DEADLINE_MS = 25_000;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function isTransientRefreshFailure(error: unknown): boolean {
  const status = (error as HttpErrorLike)?.response?.status;
  return status === undefined || status >= 500;
}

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

const LOCKOUT_CODES: readonly string[] = ['ACCOUNT_LOCKED', 'MFA_LOCKED'];

function retryAfterSeconds(error: HttpErrorLike): number | undefined {
  const fromBody = Number(error.response?.data?.retryAfter);
  if (Number.isFinite(fromBody) && fromBody > 0) return fromBody;
  const fromHeader = Number(error.response?.headers?.['retry-after']);
  return Number.isFinite(fromHeader) && fromHeader > 0 ? fromHeader : undefined;
}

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

    const logAtLevel = isNetworkError(error) ? logger.warn : logger.error;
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

      if (errorCode === 'TOKEN_EXPIRED' && !originalRequest._retry) {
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

          const storedRefreshToken = await SecureStore.getItemAsync(
            SECURE_STORE_KEYS.REFRESH_TOKEN
          );
          if (storedRefreshToken && storedRefreshToken !== refreshToken) {
            processQueue(refreshError);
            return Promise.reject(refreshError);
          }

          failedQueue = [];

          await endSession(
            refreshKeyError
              ? 'key_lost'
              : refreshRequestFailed && isTransientRefreshFailure(refreshError)
                ? 'unreachable'
                : sessionEndReason((refreshError as HttpErrorLike)?.response?.data?.code)
          );

          return new Promise(() => {});
        } finally {
          isRefreshing = false;
        }
      }

      if (FORCE_LOGOUT_CODES.includes(errorCode)) {
        await endSession(sessionEndReason(errorCode));

        return new Promise(() => {});
      }
    }

    if (
      error.response?.status === 403 &&
      error.response?.data?.code === 'ACCOUNT_DISABLED' &&
      bearerToken(originalRequest)
    ) {
      await endSession('account_disabled');
      return new Promise(() => {});
    }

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

    if (backendCode === 'SUSPICIOUS_CONTENT' && error.response?.data) {
      const refusedText = t('errors.refusedText');
      error.response.data.error = refusedText;
      error.message = refusedText;
    }

    return Promise.reject(error);
  }
);

export default api;
