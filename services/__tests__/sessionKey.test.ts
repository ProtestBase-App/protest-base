jest.mock('@/utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import {
  createSessionKeyAsync,
  createSessionKeyProofAsync,
  deleteSessionKeyAsync,
  sessionKeyStateAsync,
} from '@/modules/session-key';
import {
  deleteSessionKey,
  ensureSessionKey,
  isBoundToken,
  noteServerDate,
  proofFor,
  proofIssuedAt,
  resetSessionKeyClock,
  sessionKeyErrorKind,
  startSessionKey,
} from '@/services/sessionKey';
import { logger } from '@/utils/logger';

const mockCreateKey = createSessionKeyAsync as jest.Mock;
const mockProof = createSessionKeyProofAsync as jest.Mock;
const mockDeleteKey = deleteSessionKeyAsync as jest.Mock;
const mockKeyState = sessionKeyStateAsync as jest.Mock;

const tokenWithClaims = (claims: Record<string, unknown>) =>
  `header.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.signature`;

describe('services/sessionKey', () => {
  afterEach(() => {
    jest.clearAllMocks();
    mockProof.mockResolvedValue(null);
    mockKeyState.mockResolvedValue('absent');
    mockCreateKey.mockResolvedValue(undefined);
    mockDeleteKey.mockResolvedValue(undefined);
    resetSessionKeyClock();
  });

  describe('clock', () => {
    it('uses the phone clock until a server date arrives', () => {
      expect(Math.abs(proofIssuedAt() - Math.floor(Date.now() / 1000))).toBeLessThanOrEqual(1);
    });

    it('follows the server clock from a Date header', () => {
      const serverNow = Date.now() - 20 * 60 * 1000;
      noteServerDate({ date: new Date(serverNow).toUTCString() });

      expect(Math.abs(proofIssuedAt() - Math.floor(serverNow / 1000))).toBeLessThanOrEqual(2);
    });

    it('reads the header through an axios headers object', () => {
      const serverNow = Date.now() + 20 * 60 * 1000;
      const headers = {
        get: (name: string) => (name === 'date' ? new Date(serverNow).toUTCString() : undefined),
      };
      noteServerDate(headers);

      expect(Math.abs(proofIssuedAt() - Math.floor(serverNow / 1000))).toBeLessThanOrEqual(2);
    });

    it('ignores a cached answer, an unreadable date and a missing one', () => {
      const shifted = new Date(Date.now() + 20 * 60 * 1000).toUTCString();
      noteServerDate({ date: shifted, age: '120' });
      noteServerDate({ date: 'not a date' });
      noteServerDate(undefined);

      expect(Math.abs(proofIssuedAt() - Math.floor(Date.now() / 1000))).toBeLessThanOrEqual(1);
    });
  });

  describe('sessionKeyErrorKind', () => {
    it.each([
      ['DPOP_PROOF_STALE', 'retry'],
      ['DPOP_PROOF_REPLAYED', 'retry'],
      ['DPOP_PROOF_REQUIRED', 'repair'],
      ['DPOP_PROOF_INVALID', 'repair'],
      ['DPOP_KEY_MISMATCH', 'mismatch'],
      ['DPOP_SOMETHING_NEW', 'retry'],
      ['INVALID_TOKEN', null],
      [undefined, null],
    ])('maps %s to %s', (code, kind) => {
      expect(sessionKeyErrorKind(code)).toBe(kind);
    });
  });

  describe('isBoundToken', () => {
    it('tells a bound token from an unbound one', () => {
      expect(isBoundToken(tokenWithClaims({ cnf: { jkt: 'thumbprint' } }))).toBe(true);
      expect(isBoundToken(tokenWithClaims({ sessionId: 's' }))).toBe(false);
    });

    it('treats a token it cannot read as unbound', () => {
      expect(isBoundToken('not-a-jwt')).toBe(false);
      expect(isBoundToken('a.%%%.c')).toBe(false);
    });
  });

  describe('proofFor', () => {
    it('signs with the upper case method and the URL without query or fragment', async () => {
      mockProof.mockResolvedValueOnce('proof');

      await expect(
        proofFor('post', 'https://api.example.com/api/v1/events?draft=1#top', 'token')
      ).resolves.toBe('proof');
      expect(mockProof).toHaveBeenCalledWith({
        htm: 'POST',
        htu: 'https://api.example.com/api/v1/events',
        iat: expect.any(Number),
        accessToken: 'token',
      });
    });

    it('gives no proof, never an error, when signing fails', async () => {
      mockProof.mockRejectedValueOnce(new Error('Keystore unavailable'));

      await expect(proofFor('get', 'https://api.example.com/x')).resolves.toBeNull();
      expect(logger.warn).toHaveBeenCalled();
    });
  });

  describe('key lifecycle', () => {
    it('carries on without a key when one cannot be made', async () => {
      mockCreateKey.mockRejectedValueOnce(new Error('Secure Enclave unavailable'));

      await expect(startSessionKey()).resolves.toBeUndefined();
      expect(logger.warn).toHaveBeenCalled();
    });

    it('makes a key for an unbound session that has none', async () => {
      await ensureSessionKey(tokenWithClaims({ sessionId: 's' }));

      expect(mockCreateKey).toHaveBeenCalledTimes(1);
    });

    it('leaves a bound session, a present key and an unreadable key state alone', async () => {
      await ensureSessionKey(tokenWithClaims({ cnf: { jkt: 'thumbprint' } }));
      mockKeyState.mockResolvedValueOnce('present');
      await ensureSessionKey(tokenWithClaims({ sessionId: 's' }));
      mockKeyState.mockRejectedValueOnce(new Error('Interaction not allowed'));
      await ensureSessionKey(tokenWithClaims({ sessionId: 's' }));

      expect(mockCreateKey).not.toHaveBeenCalled();
    });

    it('never throws when the key cannot be deleted', async () => {
      mockDeleteKey.mockRejectedValueOnce(new Error('Keychain error'));

      await expect(deleteSessionKey()).resolves.toBeUndefined();
    });
  });
});
