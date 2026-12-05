import * as SecureStore from 'expo-secure-store';
import { SECURE_STORE_KEYS } from '@/constants/StorageConfig';
import api from '@/services/api';
import { storeSession } from '@/services/auth.service';
import { startSessionKey } from '@/services/sessionKey';
import type {
  AddFactorProof,
  EnrollPasskeyOptionsResponse,
  MfaCodeMethod,
  MfaEnrollment,
  MfaFactorChange,
  MfaFactorChangeResponse,
  MfaMethodRemoveResponse,
  MfaOverview,
  MfaOverviewResponse,
  MfaPasskeyOptionsResponse,
  MfaSignInData,
  MfaSignInResponse,
  MfaSignInResult,
  PasskeyRegisterOptionsResponse,
  PasskeySignInOptionsResponse,
  ReauthResponse,
  RecoveryCodesResponse,
  TotpSetup,
  TotpSetupResponse,
} from '@/types/mfa.types';
import type {
  PasskeyAssertion,
  PasskeyCreationOptions,
  PasskeyRegistration,
  PasskeyRequestOptions,
} from '@/types/passkey.types';
import type { User } from '@/types/auth.types';
import { toAuthError } from '@/utils/authError';
import { logger } from '@/utils/logger';
import { isNetworkError } from '@/utils/networkError';
import { SECURE_STORE_OPTIONS } from '@/utils/secureStoreOptions';

// A resumed setup with less time than this left would run out before the user could finish it.
const MIN_RESUME_SECONDS = 30;

interface PendingEnrollmentRecord {
  enrollmentToken: string;
  expiresAt: number;
}

// The interceptor's rate-limit and lockout errors (MFA_LOCKED with its `retryAfter`) and network
// failures reach the screen as they are; anything else keeps the backend's code and body.
function toMfaError(error: unknown, fallbackMessage: string): unknown {
  if ((error as { isRateLimited?: unknown })?.isRateLimited === true || isNetworkError(error)) {
    return error;
  }
  return toAuthError(error, fallbackMessage);
}

function isSignInData(data: Partial<MfaSignInData> | undefined): data is MfaSignInData {
  return !!(data?.accessToken && data.refreshToken && data.session?.$id && data.user);
}

export function addFactorProofFrom(
  data: Partial<MfaSignInData> | undefined,
  now: number = Date.now()
): AddFactorProof | undefined {
  if (!data?.reauthToken) return undefined;
  const seconds =
    typeof data.reauthExpiresIn === 'number' && data.reauthExpiresIn > 0
      ? data.reauthExpiresIn
      : 300;
  return { token: data.reauthToken, expiresAt: now + seconds * 1000 };
}

function signInResult(user: User, data: Partial<MfaSignInData> | undefined): MfaSignInResult {
  const proof = addFactorProofFrom(data);
  return {
    user,
    recoveryCodesRemaining: data?.recoveryCodesRemaining,
    ...(proof ? { addFactorProof: proof } : {}),
  };
}

/** The second step of a sign-in: a code from the authenticator app or a recovery code. */
export async function verifyMfaCode(
  challengeId: string,
  method: MfaCodeMethod,
  code: string
): Promise<MfaSignInResult> {
  try {
    const response = await api.post<MfaSignInResponse>(
      '/auth/mfa/verify',
      { challengeId, method, code },
      { sessionKeyProof: true }
    );
    const data = response.data?.data;
    const user = await storeSession(data);
    return signInResult(user, data);
  } catch (error) {
    throw toMfaError(error, 'Verification failed');
  }
}

export async function getMfaPasskeyOptions(challengeId: string): Promise<PasskeyRequestOptions> {
  try {
    const response = await api.post<MfaPasskeyOptionsResponse>('/auth/mfa/webauthn/options', {
      challengeId,
    });
    const options = response.data?.data?.options;
    if (!options?.challenge) {
      throw new Error('Invalid passkey options from server');
    }
    return options;
  } catch (error) {
    throw toMfaError(error, 'Could not start the passkey step');
  }
}

export async function verifyMfaPasskey(
  challengeId: string,
  response: PasskeyAssertion
): Promise<MfaSignInResult> {
  try {
    const answer = await api.post<MfaSignInResponse>(
      '/auth/mfa/verify',
      { challengeId, method: 'webauthn', response },
      { sessionKeyProof: true }
    );
    const data = answer.data?.data;
    const user = await storeSession(data);
    return signInResult(user, data);
  } catch (error) {
    throw toMfaError(error, 'Verification failed');
  }
}

export async function getPasskeySignInOptions(): Promise<{
  challengeId: string;
  options: PasskeyRequestOptions;
}> {
  try {
    const response = await api.post<PasskeySignInOptionsResponse>(
      '/auth/mfa/passkey-sign-in/options',
      {}
    );
    const data = response.data?.data;
    if (!data?.challengeId || !data.options?.challenge) {
      throw new Error('Invalid passkey options from server');
    }
    return { challengeId: data.challengeId, options: data.options };
  } catch (error) {
    throw toMfaError(error, 'Could not start signing in with a passkey');
  }
}

export async function signInWithPasskey(
  challengeId: string,
  response: PasskeyAssertion
): Promise<User> {
  try {
    await startSessionKey();
    const answer = await api.post<MfaSignInResponse>(
      '/auth/mfa/passkey-sign-in/verify',
      { challengeId, response },
      { sessionKeyProof: true }
    );
    return await storeSession(answer.data?.data);
  } catch (error) {
    throw toMfaError(error, 'Signing in with a passkey failed');
  }
}

/** Enrolment demanded at login: creates the authenticator entry to add to an app. */
export async function startTotpEnrollment(enrollmentToken: string): Promise<TotpSetup> {
  try {
    const response = await api.post<TotpSetupResponse>('/auth/mfa/enroll/totp/setup', {
      enrollmentToken,
    });
    const setup = response.data?.data;
    if (!setup?.methodId || !setup.otpauthUri || !setup.manualKey) {
      throw new Error('Invalid setup response from server');
    }
    return setup;
  } catch (error) {
    throw toMfaError(error, 'Could not start the setup');
  }
}

/**
 * Confirms the authenticator with its first code. The answer signs the user in and carries the
 * recovery codes; the caller stores the session (`storeSession`) once the codes are saved.
 */
export async function confirmTotpEnrollment(
  enrollmentToken: string,
  methodId: string,
  code: string
): Promise<MfaSignInData> {
  try {
    const response = await api.post<MfaSignInResponse>(
      '/auth/mfa/enroll/totp/confirm',
      { enrollmentToken, methodId, code },
      { sessionKeyProof: true }
    );
    const data = response.data?.data;
    if (!isSignInData(data)) {
      throw new Error('Invalid login response from server');
    }
    return data;
  } catch (error) {
    throw toMfaError(error, 'Verification failed');
  }
}

// Only the error's name: SecureStore messages can quote what they failed on.
function logPendingEnrollmentError(action: 'save' | 'read' | 'clear', error: unknown): void {
  logger.warn('[MFA] Pending setup storage failed', {
    action,
    error: error instanceof Error ? error.name : typeof error,
  });
}

function parsePendingEnrollment(raw: string): PendingEnrollmentRecord | null {
  try {
    const value = JSON.parse(raw) as Partial<PendingEnrollmentRecord>;
    if (
      typeof value.enrollmentToken === 'string' &&
      value.enrollmentToken &&
      typeof value.expiresAt === 'number'
    ) {
      return { enrollmentToken: value.enrollmentToken, expiresAt: value.expiresAt };
    }
  } catch (error) {
    logPendingEnrollmentError('read', error);
  }
  return null;
}

/**
 * Keeps the setup demanded at sign-in across a restart. The setup sends the user to their
 * authenticator app, and Android may close ProtestBase meanwhile; signing in again would make a
 * new key, and the entry just added would stop working. Never throws: losing the record only
 * costs a new sign-in.
 */
export async function savePendingEnrollment(enrollment: MfaEnrollment): Promise<void> {
  const record: PendingEnrollmentRecord = {
    enrollmentToken: enrollment.enrollmentToken,
    expiresAt: Date.now() + enrollment.expiresIn * 1000,
  };
  try {
    await SecureStore.setItemAsync(
      SECURE_STORE_KEYS.PENDING_MFA_ENROLLMENT,
      JSON.stringify(record),
      SECURE_STORE_OPTIONS
    );
  } catch (error) {
    logPendingEnrollmentError('save', error);
  }
}

export async function clearPendingEnrollment(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(SECURE_STORE_KEYS.PENDING_MFA_ENROLLMENT);
  } catch (error) {
    logPendingEnrollmentError('clear', error);
  }
}

/** The setup to resume, or null. Never throws, and drops a record it can't resume. */
export async function loadPendingEnrollment(now = Date.now()): Promise<MfaEnrollment | null> {
  let raw: string | null;
  try {
    raw = await SecureStore.getItemAsync(SECURE_STORE_KEYS.PENDING_MFA_ENROLLMENT);
  } catch (error) {
    logPendingEnrollmentError('read', error);
    await clearPendingEnrollment();
    return null;
  }
  if (!raw) return null;

  const record = parsePendingEnrollment(raw);
  const secondsLeft = record ? Math.floor((record.expiresAt - now) / 1000) : 0;
  if (!record || secondsLeft < MIN_RESUME_SECONDS) {
    await clearPendingEnrollment();
    return null;
  }
  return { enrollmentToken: record.enrollmentToken, methods: ['totp'], expiresIn: secondsLeft };
}

/** Step-up proof for one sensitive action (deleting the account): the password and a code. */
export async function reauthenticate(
  password: string,
  method?: MfaCodeMethod,
  code?: string
): Promise<string> {
  try {
    const response = await api.post<ReauthResponse>(
      '/auth/reauth',
      method && code ? { password, method, code } : { password }
    );
    const reauthToken = response.data?.data?.reauthToken;
    if (!reauthToken) {
      throw new Error('Invalid reauth response from server');
    }
    return reauthToken;
  } catch (error) {
    throw toMfaError(error, 'Verification failed');
  }
}

export async function getReauthPasskeyOptions(): Promise<PasskeyRequestOptions> {
  try {
    const response = await api.post<MfaPasskeyOptionsResponse>(
      '/auth/mfa/webauthn/reauth-options',
      {}
    );
    const options = response.data?.data?.options;
    if (!options?.challenge) {
      throw new Error('Invalid passkey options from server');
    }
    return options;
  } catch (error) {
    throw toMfaError(error, 'Could not start the passkey step');
  }
}

export async function reauthenticateWithPasskey(
  password: string,
  response: PasskeyAssertion
): Promise<string> {
  try {
    const answer = await api.post<ReauthResponse>('/auth/reauth', {
      password,
      method: 'webauthn',
      response,
    });
    const reauthToken = answer.data?.data?.reauthToken;
    if (!reauthToken) {
      throw new Error('Invalid reauth response from server');
    }
    return reauthToken;
  } catch (error) {
    throw toMfaError(error, 'Verification failed');
  }
}

export async function getMfaOverview(): Promise<MfaOverview> {
  try {
    const response = await api.get<MfaOverviewResponse>('/auth/mfa/methods');
    const data = response.data?.data;
    if (!data || !Array.isArray(data.methods)) {
      throw new Error('Invalid response from server');
    }
    return data;
  } catch (error) {
    throw toMfaError(error, 'Could not load your ways to sign in');
  }
}

export async function startTotpSetup(reauthToken: string): Promise<TotpSetup> {
  try {
    const response = await api.post<TotpSetupResponse>('/auth/mfa/totp/setup', { reauthToken });
    const setup = response.data?.data;
    if (!setup?.methodId || !setup.otpauthUri || !setup.manualKey) {
      throw new Error('Invalid setup response from server');
    }
    return setup;
  } catch (error) {
    throw toMfaError(error, 'Could not start the setup');
  }
}

function factorChange(data: Partial<MfaFactorChange> | undefined): MfaFactorChange {
  return {
    ...(data?.recoveryCodes?.length ? { recoveryCodes: data.recoveryCodes } : {}),
    otherSessionsRevoked:
      typeof data?.otherSessionsRevoked === 'number' ? data.otherSessionsRevoked : 0,
  };
}

export async function confirmTotpSetup(methodId: string, code: string): Promise<MfaFactorChange> {
  try {
    const response = await api.post<MfaFactorChangeResponse>('/auth/mfa/totp/confirm', {
      methodId,
      code,
    });
    return factorChange(response.data?.data);
  } catch (error) {
    throw toMfaError(error, 'Verification failed');
  }
}

export async function getPasskeyRegistrationOptions(
  reauthToken: string
): Promise<PasskeyCreationOptions> {
  try {
    const response = await api.post<PasskeyRegisterOptionsResponse>(
      '/auth/mfa/webauthn/register/options',
      { reauthToken }
    );
    const options = response.data?.data?.options;
    if (!options?.challenge) {
      throw new Error('Invalid passkey options from server');
    }
    return options;
  } catch (error) {
    throw toMfaError(error, 'Could not start adding a passkey');
  }
}

export async function registerPasskey(response: PasskeyRegistration): Promise<MfaFactorChange> {
  try {
    const answer = await api.post<MfaFactorChangeResponse>('/auth/mfa/webauthn/register/verify', {
      response,
    });
    return factorChange(answer.data?.data);
  } catch (error) {
    throw toMfaError(error, 'Could not add the passkey');
  }
}

export async function removeMfaMethod(
  methodId: string,
  reauthToken: string
): Promise<{ remainingFactors: number; otherSessionsRevoked: number }> {
  try {
    const response = await api.delete<MfaMethodRemoveResponse>(
      `/auth/mfa/methods/${encodeURIComponent(methodId)}`,
      { data: { reauthToken } }
    );
    const data = response.data?.data;
    return {
      remainingFactors: typeof data?.remainingFactors === 'number' ? data.remainingFactors : 0,
      otherSessionsRevoked:
        typeof data?.otherSessionsRevoked === 'number' ? data.otherSessionsRevoked : 0,
    };
  } catch (error) {
    throw toMfaError(error, 'Could not remove the method');
  }
}

export async function regenerateRecoveryCodes(reauthToken: string): Promise<string[]> {
  try {
    const response = await api.post<RecoveryCodesResponse>('/auth/mfa/recovery-codes/regenerate', {
      reauthToken,
    });
    const codes = response.data?.data?.recoveryCodes;
    if (!Array.isArray(codes) || codes.length === 0) {
      throw new Error('Invalid response from server');
    }
    return codes;
  } catch (error) {
    throw toMfaError(error, 'Could not create new recovery codes');
  }
}

export async function getEnrollPasskeyOptions(
  enrollmentToken: string
): Promise<PasskeyCreationOptions> {
  try {
    const response = await api.post<EnrollPasskeyOptionsResponse>(
      '/auth/mfa/enroll/webauthn/register/options',
      { enrollmentToken }
    );
    const options = response.data?.data?.options;
    if (!options?.challenge) {
      throw new Error('Invalid passkey options from server');
    }
    return options;
  } catch (error) {
    throw toMfaError(error, 'Could not start the passkey setup');
  }
}

export async function confirmPasskeyEnrollment(
  enrollmentToken: string,
  response: PasskeyRegistration
): Promise<MfaSignInData> {
  try {
    const answer = await api.post<MfaSignInResponse>(
      '/auth/mfa/enroll/webauthn/register/verify',
      { enrollmentToken, response },
      { sessionKeyProof: true }
    );
    const data = answer.data?.data;
    if (!isSignInData(data)) {
      throw new Error('Invalid login response from server');
    }
    return data;
  } catch (error) {
    throw toMfaError(error, 'Could not set up the passkey');
  }
}
