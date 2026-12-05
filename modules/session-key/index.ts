import { requireOptionalNativeModule } from 'expo';

export type SessionKeyState = 'present' | 'absent';

export interface SessionKeyProofRequest {
  htm: string;
  htu: string;
  iat: number;
  accessToken: string | null;
}

interface SessionKeyNativeModule {
  createKeyAsync(): Promise<void>;
  keyStateAsync(): Promise<SessionKeyState>;
  createProofAsync(
    htm: string,
    htu: string,
    iat: number,
    accessToken: string | null
  ): Promise<string | null>;
  deleteKeyAsync(): Promise<void>;
}

const NativeSessionKey = requireOptionalNativeModule<SessionKeyNativeModule>('SessionKey');

function nativeModule(): SessionKeyNativeModule {
  if (!NativeSessionKey) {
    throw new Error('The SessionKey native module is not linked');
  }
  return NativeSessionKey;
}

export async function createSessionKeyAsync(): Promise<void> {
  await nativeModule().createKeyAsync();
}

export async function sessionKeyStateAsync(): Promise<SessionKeyState> {
  return nativeModule().keyStateAsync();
}

export async function createSessionKeyProofAsync(
  request: SessionKeyProofRequest
): Promise<string | null> {
  return nativeModule().createProofAsync(
    request.htm,
    request.htu,
    request.iat,
    request.accessToken
  );
}

export async function deleteSessionKeyAsync(): Promise<void> {
  await nativeModule().deleteKeyAsync();
}
