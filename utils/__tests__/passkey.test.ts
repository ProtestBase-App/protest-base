jest.mock('@/utils/logger', () => ({
  logger: { warn: jest.fn(), info: jest.fn(), debug: jest.fn(), error: jest.fn() },
}));

import { Platform } from 'react-native';
import { Passkey } from 'react-native-passkey';
import type { PasskeyRequestOptions } from '@/types/passkey.types';
import { logger } from '@/utils/logger';
import {
  classifyPasskeyError,
  deviceMaySupportPasskeys,
  getPasskeyAssertion,
  normalizeAssertion,
  PasskeyError,
  toBase64Url,
} from '@/utils/passkey';

const mockGet = Passkey.get as jest.Mock;

const options: PasskeyRequestOptions = {
  challenge: 'server-challenge',
  rpId: 'protestbase.be',
  allowCredentials: [
    { id: 'credential-1', type: 'public-key', transports: ['internal', 'hybrid'] },
  ],
  userVerification: 'required',
  timeout: 300000,
};

const STANDARD = '+/v/+w==';
const URL_SAFE = '-_v_-w';

const answer = {
  id: 'credential-1',
  rawId: 'credential-1',
  type: 'public-key',
  authenticatorAttachment: 'platform',
  response: {
    authenticatorData: 'auth-data',
    clientDataJSON: 'client-data',
    signature: 'signature',
    userHandle: 'user-handle',
  },
  clientExtensionResults: {},
};

describe('deviceMaySupportPasskeys', () => {
  it.each([
    ['android', 27, false],
    ['android', 28, true],
    ['android', 36, true],
    ['ios', '15.8', false],
    ['ios', '16.4', true],
    ['ios', '27.0', true],
    ['web', '1', false],
  ])('%s %s → %s', (os, version, expected) => {
    expect(deviceMaySupportPasskeys(os, version)).toBe(expected);
  });
});

describe('classifyPasskeyError', () => {
  it.each([
    [{ error: 'UserCancelled' }, 'cancelled'],
    [{ error: 'TimedOut' }, 'cancelled'],
    [{ error: 'NoCredentials' }, 'noPasskey'],
    [{ error: 'NotSupported' }, 'unsupported'],
    [{ error: 'NoCreateOption' }, 'unsupported'],
    [{ error: 'RequestFailed' }, 'failed'],
    [{ error: 'UnknownError' }, 'failed'],
    [new Error('boom'), 'failed'],
    [undefined, 'failed'],
  ])('%j → %s', (error, expected) => {
    expect(classifyPasskeyError(error, 'ios', '18.0')).toBe(expected);
  });

  it('reads an unnamed native error below Android 14 as no passkey support', () => {
    const error = { error: 'Native error', message: 'no provider dependencies found' };
    expect(classifyPasskeyError(error, 'android', 33)).toBe('unsupported');
    expect(classifyPasskeyError(error, 'android', 34)).toBe('failed');
    expect(classifyPasskeyError(error, 'ios', '18.0')).toBe('failed');
  });
});

describe('toBase64Url', () => {
  it('turns standard base64 into base64url without padding', () => {
    expect(toBase64Url(STANDARD)).toBe(URL_SAFE);
  });

  it('leaves base64url as it is', () => {
    expect(toBase64Url(URL_SAFE)).toBe(URL_SAFE);
  });
});

describe('normalizeAssertion', () => {
  it('writes every binary field as base64url and sends rawId equal to id', () => {
    const result = normalizeAssertion({
      ...answer,
      id: STANDARD,
      rawId: 'something-else',
      response: {
        authenticatorData: STANDARD,
        clientDataJSON: STANDARD,
        signature: STANDARD,
        userHandle: STANDARD,
      },
    });

    expect(result).toEqual({
      id: URL_SAFE,
      rawId: URL_SAFE,
      type: 'public-key',
      authenticatorAttachment: 'platform',
      response: {
        authenticatorData: URL_SAFE,
        clientDataJSON: URL_SAFE,
        signature: URL_SAFE,
        userHandle: URL_SAFE,
      },
      clientExtensionResults: {},
    });
  });

  it('drops what an assertion should not carry and fills in missing extension results', () => {
    const result = normalizeAssertion({
      id: 'credential-1',
      response: {
        authenticatorData: 'auth-data',
        clientDataJSON: 'client-data',
        signature: 'signature',
        attestationObject: 'not-part-of-an-assertion',
      },
    });

    expect(result.response).toEqual({
      authenticatorData: 'auth-data',
      clientDataJSON: 'client-data',
      signature: 'signature',
    });
    expect(result.rawId).toBe('credential-1');
    expect(result.clientExtensionResults).toEqual({});
    expect(result).not.toHaveProperty('authenticatorAttachment');
  });
});

describe('getPasskeyAssertion', () => {
  const originalVersion = Object.getOwnPropertyDescriptor(Platform, 'Version');

  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(Platform, 'Version', { get: () => '18.0', configurable: true });
  });

  afterAll(() => {
    if (originalVersion) Object.defineProperty(Platform, 'Version', originalVersion);
  });

  it("passes the server's options to the platform unchanged and returns the normalized answer", async () => {
    mockGet.mockResolvedValueOnce(answer);

    const result = await getPasskeyAssertion(options);

    expect(mockGet).toHaveBeenCalledWith(options);
    expect(result).toEqual(normalizeAssertion(answer));
  });

  it('turns a closed sheet into a quiet cancellation', async () => {
    mockGet.mockRejectedValueOnce({ error: 'UserCancelled', message: 'The user cancelled.' });

    const error = await getPasskeyAssertion(options).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(PasskeyError);
    expect(error).toMatchObject({ reason: 'cancelled', code: 'UserCancelled' });
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('logs only the code of a failure, never the options or the answer', async () => {
    mockGet.mockRejectedValueOnce({ error: 'RequestFailed', message: options.challenge });

    await expect(getPasskeyAssertion(options)).rejects.toMatchObject({ reason: 'failed' });
    expect(logger.warn).toHaveBeenCalledWith('[Passkey] No answer', {
      reason: 'failed',
      code: 'RequestFailed',
    });
    expect(JSON.stringify((logger.warn as jest.Mock).mock.calls)).not.toContain(options.challenge);
  });

  it('refuses an answer without a signature', async () => {
    mockGet.mockResolvedValueOnce({ id: 'credential-1', response: { clientDataJSON: 'x' } });

    await expect(getPasskeyAssertion(options)).rejects.toMatchObject({ reason: 'failed' });
  });

  it('does not ask the platform when the options have no relying party', async () => {
    await expect(getPasskeyAssertion({ challenge: 'c' })).rejects.toMatchObject({
      reason: 'failed',
    });
    expect(mockGet).not.toHaveBeenCalled();
  });

  it('does not ask the platform on a device too old for passkeys', async () => {
    Object.defineProperty(Platform, 'Version', { get: () => '15.8', configurable: true });

    await expect(getPasskeyAssertion(options)).rejects.toMatchObject({ reason: 'unsupported' });
    expect(mockGet).not.toHaveBeenCalled();
  });
});
