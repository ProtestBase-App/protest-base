import {
  createSessionKeyAsync,
  createSessionKeyProofAsync,
  deleteSessionKeyAsync,
  sessionKeyStateAsync,
} from '@/modules/session-key';
import { logger } from '@/utils/logger';

export type SessionKeyErrorKind = 'retry' | 'repair' | 'mismatch';

const SESSION_KEY_ERROR_PREFIX = 'DPOP_';

const SESSION_KEY_ERROR_KINDS: Readonly<Record<string, SessionKeyErrorKind>> = {
  DPOP_PROOF_STALE: 'retry',
  DPOP_PROOF_REPLAYED: 'retry',
  DPOP_PROOF_REQUIRED: 'repair',
  DPOP_PROOF_INVALID: 'repair',
  DPOP_KEY_MISMATCH: 'mismatch',
};

let clockOffsetMs = 0;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function readHeader(headers: unknown, name: string): string | undefined {
  if (!headers || typeof headers !== 'object') return undefined;
  const getter = (headers as { get?: unknown }).get;
  const value =
    typeof getter === 'function'
      ? getter.call(headers, name)
      : (headers as Record<string, unknown>)[name];
  return typeof value === 'string' && value ? value : undefined;
}

export function noteServerDate(headers: unknown): void {
  const date = readHeader(headers, 'date');
  if (!date || readHeader(headers, 'age')) return;
  const serverTime = Date.parse(date);
  if (Number.isNaN(serverTime)) return;
  clockOffsetMs = serverTime - Date.now();
}

export function proofIssuedAt(): number {
  return Math.floor((Date.now() + clockOffsetMs) / 1000);
}

export function resetSessionKeyClock(): void {
  clockOffsetMs = 0;
}

export function sessionKeyErrorKind(code: unknown): SessionKeyErrorKind | null {
  if (typeof code !== 'string' || !code.startsWith(SESSION_KEY_ERROR_PREFIX)) return null;
  return SESSION_KEY_ERROR_KINDS[code] ?? 'retry';
}

function tokenClaims(token: string): Record<string, unknown> | null {
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    const base64 = payload
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(payload.length / 4) * 4, '=');
    const claims: unknown = JSON.parse(atob(base64));
    return claims && typeof claims === 'object' ? (claims as Record<string, unknown>) : null;
  } catch (error) {
    logger.warn('[SessionKey] Could not read the token claims', { error: errorMessage(error) });
    return null;
  }
}

export function isBoundToken(token: string): boolean {
  const confirmation = tokenClaims(token)?.cnf;
  return Boolean(confirmation && typeof confirmation === 'object');
}

export async function startSessionKey(): Promise<void> {
  try {
    await createSessionKeyAsync();
  } catch (error) {
    logger.warn('[SessionKey] Could not create a key, the session will not be bound', {
      error: errorMessage(error),
    });
  }
}

export async function ensureSessionKey(refreshToken: string): Promise<void> {
  if (isBoundToken(refreshToken)) return;
  try {
    if ((await sessionKeyStateAsync()) === 'absent') {
      await createSessionKeyAsync();
    }
  } catch (error) {
    logger.warn('[SessionKey] Could not prepare a key for the refresh', {
      error: errorMessage(error),
    });
  }
}

export async function proofFor(
  method: string | undefined,
  url: string,
  accessToken: string | null = null
): Promise<string | null> {
  try {
    return await createSessionKeyProofAsync({
      htm: (method ?? 'get').toUpperCase(),
      htu: url.split('#')[0].split('?')[0],
      iat: proofIssuedAt(),
      accessToken,
    });
  } catch (error) {
    logger.warn('[SessionKey] Could not sign a proof', { error: errorMessage(error) });
    return null;
  }
}

export async function deleteSessionKey(): Promise<void> {
  try {
    await deleteSessionKeyAsync();
  } catch (error) {
    logger.warn('[SessionKey] Could not delete the key', { error: errorMessage(error) });
  }
}
