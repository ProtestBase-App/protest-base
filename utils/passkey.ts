import { Platform } from 'react-native';
import {
  Passkey,
  type PasskeyCreateRequest,
  type PasskeyCreateResult,
  type PasskeyGetRequest,
  type PasskeyGetResult,
} from 'react-native-passkey';
import type {
  PasskeyAssertion,
  PasskeyCreationOptions,
  PasskeyFailureReason,
  PasskeyRegistration,
  PasskeyRequestOptions,
} from '@/types/passkey.types';
import { logger } from '@/utils/logger';

const MIN_ANDROID_API = 28;
const ANDROID_SYSTEM_CREDENTIALS_API = 34;
const MIN_IOS_MAJOR = 16;

export class PasskeyError extends Error {
  readonly reason: PasskeyFailureReason;
  readonly code: string | null;

  constructor(reason: PasskeyFailureReason, code: string | null) {
    super(`Passkey ${reason}`);
    Object.setPrototypeOf(this, PasskeyError.prototype);
    this.name = 'PasskeyError';
    this.reason = reason;
    this.code = code;
  }
}

export function deviceMaySupportPasskeys(
  os: string = Platform.OS,
  version: string | number = Platform.Version
): boolean {
  if (os === 'android') return Number(version) >= MIN_ANDROID_API;
  if (os === 'ios') return parseInt(String(version), 10) >= MIN_IOS_MAJOR;
  return false;
}

function libraryCode(error: unknown): string | null {
  const code = (error as { error?: unknown } | null)?.error;
  return typeof code === 'string' ? code : null;
}

export function classifyPasskeyError(
  error: unknown,
  os: string = Platform.OS,
  version: string | number = Platform.Version
): PasskeyFailureReason {
  switch (libraryCode(error)) {
    case 'UserCancelled':
    case 'TimedOut':
      return 'cancelled';
    case 'NoCredentials':
      return 'noPasskey';
    case 'CredentialAlreadyExists':
      return 'alreadyExists';
    case 'NotSupported':
    case 'NoCreateOption':
      return 'unsupported';
    case 'Native error':
      return os === 'android' && Number(version) < ANDROID_SYSTEM_CREDENTIALS_API
        ? 'unsupported'
        : 'failed';
    default:
      return 'failed';
  }
}

export function toBase64Url(value: string): string {
  return value.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function normalizeAssertion(result: PasskeyGetResult): PasskeyAssertion {
  const id = toBase64Url(result.id || result.rawId || '');
  const { authenticatorData, clientDataJSON, signature, userHandle } = result.response;
  return {
    id,
    rawId: id,
    type: 'public-key',
    ...(typeof result.authenticatorAttachment === 'string' && {
      authenticatorAttachment: result.authenticatorAttachment,
    }),
    response: {
      authenticatorData: toBase64Url(authenticatorData),
      clientDataJSON: toBase64Url(clientDataJSON),
      signature: toBase64Url(signature),
      ...(userHandle ? { userHandle: toBase64Url(userHandle) } : {}),
    },
    clientExtensionResults: (result.clientExtensionResults ?? {}) as Record<string, unknown>,
  };
}

export async function getPasskeyAssertion(
  options: PasskeyRequestOptions
): Promise<PasskeyAssertion> {
  if (!deviceMaySupportPasskeys()) throw new PasskeyError('unsupported', null);
  if (!options.challenge || !options.rpId) throw new PasskeyError('failed', 'InvalidOptions');

  let result: PasskeyGetResult;
  try {
    result = await Passkey.get(options as unknown as PasskeyGetRequest);
  } catch (error) {
    const reason = classifyPasskeyError(error);
    const code = libraryCode(error);
    if (reason !== 'cancelled') logger.warn('[Passkey] No answer', { reason, code });
    throw new PasskeyError(reason, code);
  }
  if (!result?.id || !result.response?.signature) {
    logger.warn('[Passkey] Incomplete answer from the platform');
    throw new PasskeyError('failed', 'IncompleteAnswer');
  }
  return normalizeAssertion(result);
}

export function normalizeRegistration(result: PasskeyCreateResult): PasskeyRegistration {
  const id = toBase64Url(result.id || result.rawId || '');
  const { clientDataJSON, attestationObject, transports, authenticatorData, publicKey } =
    result.response;
  return {
    id,
    rawId: id,
    type: 'public-key',
    ...(typeof result.authenticatorAttachment === 'string' && {
      authenticatorAttachment: result.authenticatorAttachment,
    }),
    response: {
      clientDataJSON: toBase64Url(clientDataJSON),
      attestationObject: toBase64Url(attestationObject),
      ...(Array.isArray(transports) && { transports: transports.map(String) }),
      ...(authenticatorData ? { authenticatorData: toBase64Url(authenticatorData) } : {}),
      ...(publicKey ? { publicKey: toBase64Url(publicKey) } : {}),
      ...(typeof result.response.publicKeyAlgorithm === 'number' && {
        publicKeyAlgorithm: result.response.publicKeyAlgorithm,
      }),
    },
    clientExtensionResults: (result.clientExtensionResults ?? {}) as Record<string, unknown>,
  };
}

export async function createPasskey(options: PasskeyCreationOptions): Promise<PasskeyRegistration> {
  if (!deviceMaySupportPasskeys()) throw new PasskeyError('unsupported', null);
  if (!options.challenge || !options.rp?.id || !options.user?.id) {
    throw new PasskeyError('failed', 'InvalidOptions');
  }

  let result: PasskeyCreateResult;
  try {
    result = await Passkey.create(options as unknown as PasskeyCreateRequest);
  } catch (error) {
    const reason = classifyPasskeyError(error);
    const code = libraryCode(error);
    if (reason !== 'cancelled') logger.warn('[Passkey] Not created', { reason, code });
    throw new PasskeyError(reason, code);
  }
  if (!result?.id || !result.response?.attestationObject || !result.response.clientDataJSON) {
    logger.warn('[Passkey] Incomplete registration from the platform');
    throw new PasskeyError('failed', 'IncompleteAnswer');
  }
  return normalizeRegistration(result);
}
