jest.mock('@/services/api', () => ({
  __esModule: true,
  default: { post: jest.fn(), get: jest.fn(), delete: jest.fn() },
}));

jest.mock('@/services/auth.service', () => ({
  storeSession: jest.fn(),
}));

import { AxiosError, AxiosHeaders } from 'axios';
import * as SecureStore from 'expo-secure-store';
import { SECURE_STORE_KEYS } from '@/constants/StorageConfig';
import api from '@/services/api';
import { storeSession } from '@/services/auth.service';
import {
  addFactorProofFrom,
  clearPendingEnrollment,
  confirmPasskeyEnrollment,
  confirmTotpEnrollment,
  confirmTotpSetup,
  getEnrollPasskeyOptions,
  getMfaOverview,
  getPasskeyRegistrationOptions,
  getReauthPasskeyOptions,
  getMfaPasskeyOptions,
  getPasskeySignInOptions,
  loadPendingEnrollment,
  reauthenticate,
  reauthenticateWithPasskey,
  regenerateRecoveryCodes,
  registerPasskey,
  removeMfaMethod,
  savePendingEnrollment,
  signInWithPasskey,
  startTotpEnrollment,
  startTotpSetup,
  verifyMfaCode,
  verifyMfaPasskey,
} from '@/services/mfa.service';
import type { User } from '@/types/auth.types';
import { createSessionKeyAsync } from '@/modules/session-key';
import type { PasskeyAssertion, PasskeyRegistration } from '@/types/passkey.types';
import { AuthError } from '@/utils/authError';
import { logger } from '@/utils/logger';
import { SECURE_STORE_OPTIONS } from '@/utils/secureStoreOptions';

const mockPost = api.post as jest.Mock;
const mockGet = api.get as jest.Mock;
const mockDelete = api.delete as jest.Mock;
const mockStoreSession = storeSession as jest.Mock;
const mockGetItem = SecureStore.getItemAsync as jest.Mock;
const mockSetItem = SecureStore.setItemAsync as jest.Mock;
const mockDeleteItem = SecureStore.deleteItemAsync as jest.Mock;

const CHALLENGE_ID = 'c'.repeat(43);
const ENROLLMENT_TOKEN = 'e'.repeat(43);

const user: User = {
  $id: 'user-1',
  email: 'organizer@example.org',
  name: 'Organizer',
  emailVerification: true,
  status: true,
  registration: '2026-01-01T00:00:00Z',
};

const signInData = {
  accessToken: 'access',
  refreshToken: 'refresh',
  expiresIn: 900,
  refreshExpiresIn: 259200,
  user,
  session: { $id: 'session-1' },
  secondFactor: 'totp',
};

const httpError = (status: number, data: Record<string, unknown>) => ({
  response: { status, data: { success: false, ...data } },
});

describe('mfa.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStoreSession.mockResolvedValue(user);
  });

  describe('verifyMfaCode', () => {
    it('stores the session the code unlocks', async () => {
      mockPost.mockResolvedValueOnce({
        data: { success: true, data: { ...signInData, recoveryCodesRemaining: 2 } },
      });

      const result = await verifyMfaCode(CHALLENGE_ID, 'recovery', 'ABCDE23456');

      expect(mockPost).toHaveBeenCalledWith(
        '/auth/mfa/verify',
        {
          challengeId: CHALLENGE_ID,
          method: 'recovery',
          code: 'ABCDE23456',
        },
        { sessionKeyProof: true }
      );
      expect(mockStoreSession).toHaveBeenCalledWith(
        expect.objectContaining({ accessToken: 'access', session: { $id: 'session-1' } })
      );
      expect(result).toEqual({ user, recoveryCodesRemaining: 2 });
    });

    it('keeps the code and attempts of a wrong code', async () => {
      mockPost.mockRejectedValueOnce(
        httpError(401, {
          code: 'INVALID_MFA_CODE',
          error: 'That code is incorrect or has expired',
          attemptsRemaining: 3,
        })
      );

      const error = await verifyMfaCode(CHALLENGE_ID, 'totp', '123456').catch((e: unknown) => e);

      expect(error).toBeInstanceOf(AuthError);
      expect(error).toMatchObject({
        code: 'INVALID_MFA_CODE',
        status: 401,
        details: { attemptsRemaining: 3 },
      });
      expect(mockStoreSession).not.toHaveBeenCalled();
    });

    it("passes the interceptor's MFA_LOCKED error and network failures through as they are", async () => {
      const locked = Object.assign(new Error('Too many requests.'), {
        code: 'MFA_LOCKED',
        isRateLimited: true,
        retryAfter: 900,
      });
      const offline = new AxiosError('Network Error', 'ERR_NETWORK', {
        headers: new AxiosHeaders(),
      });
      mockPost.mockRejectedValueOnce(locked).mockRejectedValueOnce(offline);

      await expect(verifyMfaCode(CHALLENGE_ID, 'totp', '123456')).rejects.toBe(locked);
      await expect(verifyMfaCode(CHALLENGE_ID, 'totp', '123456')).rejects.toBe(offline);
    });
  });

  describe('getMfaPasskeyOptions', () => {
    const options = {
      challenge: 'server-challenge',
      rpId: 'protestbase.be',
      allowCredentials: [{ id: 'credential-1', type: 'public-key', transports: ['internal'] }],
      userVerification: 'required',
      timeout: 300000,
    };

    it("returns the server's request options unchanged", async () => {
      mockPost.mockResolvedValueOnce({ data: { success: true, data: { options } } });

      await expect(getMfaPasskeyOptions(CHALLENGE_ID)).resolves.toEqual(options);
      expect(mockPost).toHaveBeenCalledWith('/auth/mfa/webauthn/options', {
        challengeId: CHALLENGE_ID,
      });
    });

    it('refuses an answer without a challenge', async () => {
      mockPost.mockResolvedValueOnce({ data: { success: true, data: {} } });

      await expect(getMfaPasskeyOptions(CHALLENGE_ID)).rejects.toThrow();
    });

    it("keeps the backend's code when the account has no passkey any more", async () => {
      mockPost.mockRejectedValueOnce(
        httpError(404, { code: 'MFA_METHOD_NOT_FOUND', error: 'No passkey is registered' })
      );

      await expect(getMfaPasskeyOptions(CHALLENGE_ID)).rejects.toMatchObject({
        code: 'MFA_METHOD_NOT_FOUND',
        status: 404,
      });
    });
  });

  describe('verifyMfaPasskey', () => {
    const assertion: PasskeyAssertion = {
      id: 'credential-1',
      rawId: 'credential-1',
      type: 'public-key',
      response: {
        authenticatorData: 'auth-data',
        clientDataJSON: 'client-data',
        signature: 'signature',
        userHandle: 'user-handle',
      },
      clientExtensionResults: {},
    };

    it('sends the answer as a webauthn proof and stores the session', async () => {
      mockPost.mockResolvedValueOnce({
        data: { success: true, data: { ...signInData, secondFactor: 'webauthn' } },
      });

      const result = await verifyMfaPasskey(CHALLENGE_ID, assertion);

      expect(mockPost).toHaveBeenCalledWith(
        '/auth/mfa/verify',
        {
          challengeId: CHALLENGE_ID,
          method: 'webauthn',
          response: assertion,
        },
        { sessionKeyProof: true }
      );
      expect(mockStoreSession).toHaveBeenCalledWith(
        expect.objectContaining({ accessToken: 'access', secondFactor: 'webauthn' })
      );
      expect(result).toEqual({ user, recoveryCodesRemaining: undefined });
    });

    it('keeps the attempts left when the passkey is not accepted', async () => {
      mockPost.mockRejectedValueOnce(
        httpError(401, {
          code: 'INVALID_MFA_CODE',
          error: 'That code is incorrect or has expired',
          attemptsRemaining: 4,
        })
      );

      await expect(verifyMfaPasskey(CHALLENGE_ID, assertion)).rejects.toMatchObject({
        code: 'INVALID_MFA_CODE',
        details: { attemptsRemaining: 4 },
      });
      expect(mockStoreSession).not.toHaveBeenCalled();
    });
  });

  describe('passkey sign-in', () => {
    const SIGN_IN_ID = 's'.repeat(43);
    const options = { challenge: 'server-challenge', rpId: 'protestbase.be', timeout: 300000 };
    const assertion: PasskeyAssertion = {
      id: 'credential-1',
      rawId: 'credential-1',
      type: 'public-key',
      response: {
        authenticatorData: 'auth-data',
        clientDataJSON: 'client-data',
        signature: 'signature',
        userHandle: 'user-handle',
      },
      clientExtensionResults: {},
    };

    it('asks for options with an empty body and returns the challenge id with them', async () => {
      mockPost.mockResolvedValueOnce({
        data: { success: true, data: { challengeId: SIGN_IN_ID, options } },
      });

      await expect(getPasskeySignInOptions()).resolves.toEqual({
        challengeId: SIGN_IN_ID,
        options,
      });
      expect(mockPost).toHaveBeenCalledWith('/auth/mfa/passkey-sign-in/options', {});
    });

    it('refuses options without a challenge id', async () => {
      mockPost.mockResolvedValueOnce({ data: { success: true, data: { options } } });

      await expect(getPasskeySignInOptions()).rejects.toThrow();
    });

    it('signs in with the answer and stores the session', async () => {
      mockPost.mockResolvedValueOnce({
        data: { success: true, data: { ...signInData, secondFactor: 'webauthn' } },
      });

      await expect(signInWithPasskey(SIGN_IN_ID, assertion)).resolves.toEqual(user);
      expect(mockPost).toHaveBeenCalledWith(
        '/auth/mfa/passkey-sign-in/verify',
        {
          challengeId: SIGN_IN_ID,
          response: assertion,
        },
        { sessionKeyProof: true }
      );
      expect(mockStoreSession).toHaveBeenCalledWith(
        expect.objectContaining({ accessToken: 'access', secondFactor: 'webauthn' })
      );
    });

    it("keeps the backend's code when the passkey proves nothing", async () => {
      mockPost.mockRejectedValueOnce(
        httpError(401, {
          code: 'PASSKEY_SIGN_IN_FAILED',
          error: 'This passkey could not sign you in.',
        })
      );

      await expect(signInWithPasskey(SIGN_IN_ID, assertion)).rejects.toMatchObject({
        code: 'PASSKEY_SIGN_IN_FAILED',
        status: 401,
      });
      expect(mockStoreSession).not.toHaveBeenCalled();
    });

    it('keeps ACCOUNT_DISABLED', async () => {
      mockPost.mockRejectedValueOnce(
        httpError(403, { code: 'ACCOUNT_DISABLED', error: 'Account is disabled' })
      );

      await expect(signInWithPasskey(SIGN_IN_ID, assertion)).rejects.toMatchObject({
        code: 'ACCOUNT_DISABLED',
      });
    });
  });

  describe('add-factor proof', () => {
    it('comes back with a sign-in that included the password and a second factor', async () => {
      jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
      mockPost.mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            ...signInData,
            recoveryCodesRemaining: 3,
            reauthToken: 'proof',
            reauthExpiresIn: 300,
          },
        },
      });

      await expect(verifyMfaCode(CHALLENGE_ID, 'recovery', 'ABCDE23456')).resolves.toEqual({
        user,
        recoveryCodesRemaining: 3,
        addFactorProof: { token: 'proof', expiresAt: 1_300_000 },
      });
      (Date.now as jest.Mock).mockRestore();
    });

    it('is absent when the backend sends none', () => {
      expect(addFactorProofFrom({ ...signInData } as never)).toBeUndefined();
    });

    it('falls back to five minutes without a lifetime', () => {
      expect(addFactorProofFrom({ reauthToken: 'proof' } as never, 0)).toEqual({
        token: 'proof',
        expiresAt: 300_000,
      });
    });
  });

  describe('passkey enrolment at sign-in', () => {
    const options = {
      challenge: 'c',
      rp: { id: 'protestbase.be', name: 'ProtestBase' },
      user: { id: 'u', name: 'organizer@example.org', displayName: '' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
    };
    const registration: PasskeyRegistration = {
      id: 'credential-1',
      rawId: 'credential-1',
      type: 'public-key',
      response: { clientDataJSON: 'c', attestationObject: 'a' },
      clientExtensionResults: {},
    };

    it('asks for options with the enrolment token', async () => {
      mockPost.mockResolvedValueOnce({ data: { success: true, data: { options } } });

      await expect(getEnrollPasskeyOptions(ENROLLMENT_TOKEN)).resolves.toEqual(options);
      expect(mockPost).toHaveBeenCalledWith('/auth/mfa/enroll/webauthn/register/options', {
        enrollmentToken: ENROLLMENT_TOKEN,
      });
    });

    it('keeps MFA_AUTHENTICATOR_REQUIRED for the step', async () => {
      mockPost.mockRejectedValueOnce(
        httpError(409, { code: 'MFA_AUTHENTICATOR_REQUIRED', error: 'Set up an authenticator app' })
      );

      await expect(getEnrollPasskeyOptions(ENROLLMENT_TOKEN)).rejects.toMatchObject({
        code: 'MFA_AUTHENTICATOR_REQUIRED',
      });
    });

    it('returns the sign-in with its recovery codes, and stores nothing yet', async () => {
      const data = { ...signInData, secondFactor: 'webauthn', recoveryCodes: ['AAAAA-BBBBB'] };
      mockPost.mockResolvedValueOnce({ data: { success: true, data } });

      await expect(confirmPasskeyEnrollment(ENROLLMENT_TOKEN, registration)).resolves.toEqual(data);
      expect(mockPost).toHaveBeenCalledWith(
        '/auth/mfa/enroll/webauthn/register/verify',
        {
          enrollmentToken: ENROLLMENT_TOKEN,
          response: registration,
        },
        { sessionKeyProof: true }
      );
      expect(mockStoreSession).not.toHaveBeenCalled();
    });
  });

  describe('startTotpEnrollment', () => {
    it('returns the authenticator to add', async () => {
      const setup = {
        methodId: 'method-1',
        otpauthUri: 'otpauth://totp/ProtestBase?secret=AAAABBBB',
        qrDataUri: 'data:image/png;base64,AAAA',
        manualKey: 'AAAABBBB',
      };
      mockPost.mockResolvedValueOnce({ data: { success: true, data: setup } });

      await expect(startTotpEnrollment(ENROLLMENT_TOKEN)).resolves.toEqual(setup);
      expect(mockPost).toHaveBeenCalledWith('/auth/mfa/enroll/totp/setup', {
        enrollmentToken: ENROLLMENT_TOKEN,
      });
    });

    it('rejects an incomplete answer', async () => {
      mockPost.mockResolvedValueOnce({ data: { success: true, data: { methodId: 'method-1' } } });

      await expect(startTotpEnrollment(ENROLLMENT_TOKEN)).rejects.toThrow(
        'Could not start the setup'
      );
    });

    it('keeps MFA_ALREADY_ENROLLED', async () => {
      mockPost.mockRejectedValueOnce(httpError(409, { code: 'MFA_ALREADY_ENROLLED', error: 'x' }));

      await expect(startTotpEnrollment(ENROLLMENT_TOKEN)).rejects.toMatchObject({
        code: 'MFA_ALREADY_ENROLLED',
      });
    });
  });

  describe('confirmTotpEnrollment', () => {
    it('returns the sign-in with its recovery codes, without storing it', async () => {
      const data = { ...signInData, recoveryCodes: ['ABCDE-23456', 'FGHJK-78923'] };
      mockPost.mockResolvedValueOnce({ data: { success: true, data } });

      await expect(confirmTotpEnrollment(ENROLLMENT_TOKEN, 'method-1', '123456')).resolves.toEqual(
        data
      );
      expect(mockPost).toHaveBeenCalledWith(
        '/auth/mfa/enroll/totp/confirm',
        {
          enrollmentToken: ENROLLMENT_TOKEN,
          methodId: 'method-1',
          code: '123456',
        },
        { sessionKeyProof: true }
      );
      expect(mockStoreSession).not.toHaveBeenCalled();
    });

    it('rejects an answer without a session', async () => {
      mockPost.mockResolvedValueOnce({
        data: { success: true, data: { ...signInData, accessToken: undefined } },
      });

      await expect(confirmTotpEnrollment(ENROLLMENT_TOKEN, 'method-1', '123456')).rejects.toThrow(
        'Verification failed'
      );
    });

    it('keeps the 400 INVALID_MFA_CODE of the confirm endpoint', async () => {
      mockPost.mockRejectedValueOnce(
        httpError(400, { code: 'INVALID_MFA_CODE', error: 'x', attemptsRemaining: 4 })
      );

      await expect(
        confirmTotpEnrollment(ENROLLMENT_TOKEN, 'method-1', '123456')
      ).rejects.toMatchObject({ code: 'INVALID_MFA_CODE', details: { attemptsRemaining: 4 } });
    });
  });

  describe('settings', () => {
    const PROOF = 'p'.repeat(43);
    const registration: PasskeyRegistration = {
      id: 'credential-1',
      rawId: 'credential-1',
      type: 'public-key',
      response: { clientDataJSON: 'client-data', attestationObject: 'attestation' },
      clientExtensionResults: {},
    };

    it('reads the overview of methods', async () => {
      const overview = {
        methods: [
          {
            id: 'm1',
            type: 'totp',
            label: null,
            confirmed: true,
            createdAt: '2026-11-01T00:00:00Z',
            lastUsedAt: null,
          },
        ],
        recoveryCodesRemaining: 8,
        policy: { policy: 'optional', required: false, requiredFrom: null },
      };
      mockGet.mockResolvedValueOnce({ data: { success: true, data: overview } });

      await expect(getMfaOverview()).resolves.toEqual(overview);
      expect(mockGet).toHaveBeenCalledWith('/auth/mfa/methods');
    });

    it('steps up with the password alone when no code is given', async () => {
      mockPost.mockResolvedValueOnce({ data: { success: true, data: { reauthToken: PROOF } } });

      await expect(reauthenticate('pw')).resolves.toBe(PROOF);
      expect(mockPost).toHaveBeenCalledWith('/auth/reauth', { password: 'pw' });
    });

    it('steps up with a passkey answer', async () => {
      const options = { challenge: 'c', rpId: 'protestbase.be' };
      const assertion = {
        id: 'credential-1',
        rawId: 'credential-1',
        type: 'public-key',
        response: { authenticatorData: 'a', clientDataJSON: 'c', signature: 's' },
        clientExtensionResults: {},
      } as PasskeyAssertion;
      mockPost
        .mockResolvedValueOnce({ data: { success: true, data: { options } } })
        .mockResolvedValueOnce({ data: { success: true, data: { reauthToken: PROOF } } });

      await expect(getReauthPasskeyOptions()).resolves.toEqual(options);
      await expect(reauthenticateWithPasskey('pw', assertion)).resolves.toBe(PROOF);
      expect(mockPost).toHaveBeenNthCalledWith(1, '/auth/mfa/webauthn/reauth-options', {});
      expect(mockPost).toHaveBeenNthCalledWith(2, '/auth/reauth', {
        password: 'pw',
        method: 'webauthn',
        response: assertion,
      });
    });

    it('adds an authenticator app with the proof, then confirms it', async () => {
      mockPost
        .mockResolvedValueOnce({
          data: {
            success: true,
            data: {
              methodId: 'm2',
              otpauthUri: 'otpauth://totp/x',
              manualKey: 'KEY',
              qrDataUri: '',
            },
          },
        })
        .mockResolvedValueOnce({
          data: {
            success: true,
            data: { confirmed: true, recoveryCodes: ['AAAAA-BBBBB'], otherSessionsRevoked: 2 },
          },
        });

      await expect(startTotpSetup(PROOF)).resolves.toMatchObject({ methodId: 'm2' });
      await expect(confirmTotpSetup('m2', '123456')).resolves.toEqual({
        recoveryCodes: ['AAAAA-BBBBB'],
        otherSessionsRevoked: 2,
      });
      expect(mockPost).toHaveBeenNthCalledWith(1, '/auth/mfa/totp/setup', { reauthToken: PROOF });
      expect(mockPost).toHaveBeenNthCalledWith(2, '/auth/mfa/totp/confirm', {
        methodId: 'm2',
        code: '123456',
      });
    });

    it('adds a passkey with the proof', async () => {
      const options = {
        challenge: 'c',
        rp: { id: 'protestbase.be', name: 'ProtestBase' },
        user: { id: 'u', name: 'organizer@example.org', displayName: 'Organizer' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
      };
      mockPost
        .mockResolvedValueOnce({ data: { success: true, data: { options } } })
        .mockResolvedValueOnce({
          data: {
            success: true,
            data: { methodId: 'm3', confirmed: true, otherSessionsRevoked: 0 },
          },
        });

      await expect(getPasskeyRegistrationOptions(PROOF)).resolves.toEqual(options);
      await expect(registerPasskey(registration)).resolves.toEqual({ otherSessionsRevoked: 0 });
      expect(mockPost).toHaveBeenNthCalledWith(1, '/auth/mfa/webauthn/register/options', {
        reauthToken: PROOF,
      });
      expect(mockPost).toHaveBeenNthCalledWith(2, '/auth/mfa/webauthn/register/verify', {
        response: registration,
      });
    });

    it('keeps MFA_AUTHENTICATOR_REQUIRED for the screen', async () => {
      mockPost.mockRejectedValueOnce(
        httpError(409, { code: 'MFA_AUTHENTICATOR_REQUIRED', error: 'Set up an authenticator app' })
      );

      await expect(getPasskeyRegistrationOptions(PROOF)).rejects.toMatchObject({
        code: 'MFA_AUTHENTICATOR_REQUIRED',
        status: 409,
      });
    });

    it('removes a method with the proof in the request body', async () => {
      mockDelete.mockResolvedValueOnce({
        data: { success: true, data: { remainingFactors: 1, otherSessionsRevoked: 3 } },
      });

      await expect(removeMfaMethod('m1', PROOF)).resolves.toEqual({
        remainingFactors: 1,
        otherSessionsRevoked: 3,
      });
      expect(mockDelete).toHaveBeenCalledWith('/auth/mfa/methods/m1', {
        data: { reauthToken: PROOF },
      });
    });

    it('keeps MFA_LAST_FACTOR_REQUIRED for the screen', async () => {
      mockDelete.mockRejectedValueOnce(
        httpError(409, { code: 'MFA_LAST_FACTOR_REQUIRED', error: 'Add another method first' })
      );

      await expect(removeMfaMethod('m1', PROOF)).rejects.toMatchObject({
        code: 'MFA_LAST_FACTOR_REQUIRED',
      });
    });

    it('creates new recovery codes with the proof', async () => {
      mockPost.mockResolvedValueOnce({
        data: { success: true, data: { recoveryCodes: ['AAAAA-BBBBB', 'CCCCC-DDDDD'] } },
      });

      await expect(regenerateRecoveryCodes(PROOF)).resolves.toEqual(['AAAAA-BBBBB', 'CCCCC-DDDDD']);
      expect(mockPost).toHaveBeenCalledWith('/auth/mfa/recovery-codes/regenerate', {
        reauthToken: PROOF,
      });
    });
  });

  describe('reauthenticate', () => {
    it('returns the single-use proof', async () => {
      mockPost.mockResolvedValueOnce({
        data: { success: true, data: { reauthToken: 'proof', expiresIn: 300 } },
      });

      await expect(reauthenticate('pw', 'totp', '123456')).resolves.toBe('proof');
      expect(mockPost).toHaveBeenCalledWith('/auth/reauth', {
        password: 'pw',
        method: 'totp',
        code: '123456',
      });
    });

    it('keeps INVALID_CREDENTIALS for a password that stopped working', async () => {
      mockPost.mockRejectedValueOnce(httpError(401, { code: 'INVALID_CREDENTIALS', error: 'x' }));

      await expect(reauthenticate('pw', 'totp', '123456')).rejects.toMatchObject({
        code: 'INVALID_CREDENTIALS',
      });
    });

    it('rejects an answer without a proof', async () => {
      mockPost.mockResolvedValueOnce({ data: { success: true, data: {} } });

      await expect(reauthenticate('pw', 'totp', '123456')).rejects.toThrow('Verification failed');
    });
  });

  describe('pending setup', () => {
    const NOW = 1_800_000_000_000;
    const KEY = SECURE_STORE_KEYS.PENDING_MFA_ENROLLMENT;
    const storedRecord = (record: unknown) =>
      mockGetItem.mockResolvedValueOnce(JSON.stringify(record));

    it('keeps the token and when it runs out, on this device only', async () => {
      const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(NOW);

      await savePendingEnrollment({
        enrollmentToken: ENROLLMENT_TOKEN,
        methods: ['totp'],
        expiresIn: 900,
      });

      expect(mockSetItem).toHaveBeenCalledWith(
        KEY,
        JSON.stringify({ enrollmentToken: ENROLLMENT_TOKEN, expiresAt: NOW + 900_000 }),
        SECURE_STORE_OPTIONS
      );
      nowSpy.mockRestore();
    });

    it('gives back the setup with the time it has left', async () => {
      storedRecord({ enrollmentToken: ENROLLMENT_TOKEN, expiresAt: NOW + 600_000 });

      await expect(loadPendingEnrollment(NOW)).resolves.toEqual({
        enrollmentToken: ENROLLMENT_TOKEN,
        methods: ['totp'],
        expiresIn: 600,
      });
      expect(mockDeleteItem).not.toHaveBeenCalled();
    });

    it('has nothing to resume when nothing is stored', async () => {
      mockGetItem.mockResolvedValueOnce(null);

      await expect(loadPendingEnrollment(NOW)).resolves.toBeNull();
      expect(mockDeleteItem).not.toHaveBeenCalled();
    });

    it.each([
      ['has run out', { enrollmentToken: ENROLLMENT_TOKEN, expiresAt: NOW - 1 }],
      ['has too little time left', { enrollmentToken: ENROLLMENT_TOKEN, expiresAt: NOW + 29_000 }],
      ['has no token', { expiresAt: NOW + 600_000 }],
    ])('drops a record that %s', async (_label, record) => {
      storedRecord(record);

      await expect(loadPendingEnrollment(NOW)).resolves.toBeNull();
      expect(mockDeleteItem).toHaveBeenCalledWith(KEY);
    });

    it('drops a record that is not JSON without logging what it holds', async () => {
      const warn = jest.spyOn(logger, 'warn').mockImplementation(() => {});
      mockGetItem.mockResolvedValueOnce(`{${ENROLLMENT_TOKEN}`);

      await expect(loadPendingEnrollment(NOW)).resolves.toBeNull();

      expect(mockDeleteItem).toHaveBeenCalledWith(KEY);
      expect(warn).toHaveBeenCalled();
      expect(JSON.stringify(warn.mock.calls)).not.toContain(ENROLLMENT_TOKEN);
      warn.mockRestore();
    });

    it('never throws when the secure store fails', async () => {
      const warn = jest.spyOn(logger, 'warn').mockImplementation(() => {});
      mockGetItem.mockRejectedValueOnce(new Error('Could not decrypt'));
      mockSetItem.mockRejectedValueOnce(new Error('Could not encrypt'));
      mockDeleteItem
        .mockRejectedValueOnce(new Error('Could not delete'))
        .mockRejectedValueOnce(new Error('Could not delete'));

      await expect(loadPendingEnrollment(NOW)).resolves.toBeNull();
      await expect(
        savePendingEnrollment({
          enrollmentToken: ENROLLMENT_TOKEN,
          methods: ['totp'],
          expiresIn: 900,
        })
      ).resolves.toBeUndefined();
      await expect(clearPendingEnrollment()).resolves.toBeUndefined();

      expect(JSON.stringify(warn.mock.calls)).not.toContain(ENROLLMENT_TOKEN);
      warn.mockRestore();
    });
  });

  describe('session key at sign in', () => {
    const mockCreateKey = createSessionKeyAsync as jest.Mock;
    const signInAnswer = {
      data: {
        success: true,
        data: {
          accessToken: 'access',
          refreshToken: 'refresh',
          session: { $id: 'session-1' },
          user,
        },
      },
    };

    beforeEach(() => {
      mockCreateKey.mockClear();
      mockStoreSession.mockResolvedValue(user);
    });

    it('makes a fresh key before a passkey sign in', async () => {
      mockPost.mockResolvedValueOnce(signInAnswer);

      await signInWithPasskey(CHALLENGE_ID, {} as PasskeyAssertion);

      expect(mockCreateKey).toHaveBeenCalledTimes(1);
      expect(mockCreateKey.mock.invocationCallOrder[0]).toBeLessThan(
        mockPost.mock.invocationCallOrder[0]
      );
    });

    it('keeps the key the password step made for the second step', async () => {
      mockPost.mockResolvedValueOnce(signInAnswer);

      await verifyMfaCode(CHALLENGE_ID, 'totp', '123456');

      expect(mockCreateKey).not.toHaveBeenCalled();
    });
  });
});
