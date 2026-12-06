import type { User } from '@/types/auth.types';
import type { PasskeyCreationOptions, PasskeyRequestOptions } from '@/types/passkey.types';

export type MfaCodeMethod = 'totp' | 'recovery';

export interface MfaChallenge {
  challengeId: string;
  methods: string[];
  expiresIn: number;
}

export interface MfaEnrollment {
  enrollmentToken: string;
  methods: string[];
  expiresIn: number;
}

export type MfaSecondStep =
  { kind: 'challenge'; challenge: MfaChallenge } | { kind: 'enroll'; enrollment: MfaEnrollment };

export interface TotpSetup {
  methodId: string;
  otpauthUri: string;
  qrDataUri: string;
  manualKey: string;
}

export interface MfaSignInData {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  refreshExpiresIn: number;
  user: User;
  session: { $id: string };
  secondFactor: 'totp' | 'recovery' | 'webauthn';
  recoveryCodesRemaining?: number;
  recoveryCodes?: string[];
  reauthToken?: string;
  reauthExpiresIn?: number;
}

export interface AddFactorProof {
  token: string;
  expiresAt: number;
}

export interface MfaSignInResult {
  user: User;
  recoveryCodesRemaining?: number;
  addFactorProof?: AddFactorProof;
}

export interface MfaSignInResponse {
  success: true;
  data: MfaSignInData;
  message?: string;
}

export interface TotpSetupResponse {
  success: true;
  data: TotpSetup;
}

export interface ReauthResponse {
  success: true;
  data: { reauthToken: string; expiresIn: number };
}

export interface MfaPasskeyOptionsResponse {
  success: true;
  data: { options: PasskeyRequestOptions };
}

export interface PasskeySignInOptionsResponse {
  success: true;
  data: { challengeId: string; options: PasskeyRequestOptions };
}

export interface MfaMethodView {
  id: string;
  type: 'totp' | 'webauthn';
  label: string | null;
  confirmed: boolean;
  createdAt: string;
  lastUsedAt: string | null;
  passkey?: { deviceType: string | null; backedUp: boolean; transports: string[] };
}

export interface MfaOverview {
  methods: MfaMethodView[];
  recoveryCodesRemaining: number;
  policy: { policy: string; required: boolean; requiredFrom: string | null };
}

export interface MfaOverviewResponse {
  success: true;
  data: MfaOverview;
}

export interface MfaFactorChange {
  recoveryCodes?: string[];
  otherSessionsRevoked: number;
}

export interface MfaFactorChangeResponse {
  success: true;
  data: MfaFactorChange & { confirmed?: boolean; methodId?: string };
}

export interface PasskeyRegisterOptionsResponse {
  success: true;
  data: { options: PasskeyCreationOptions };
}

export interface MfaMethodRemoveResponse {
  success: true;
  data: { remainingFactors: number; otherSessionsRevoked: number };
}

export interface RecoveryCodesResponse {
  success: true;
  data: { recoveryCodes: string[] };
}

export interface EnrollPasskeyOptionsResponse {
  success: true;
  data: { options: PasskeyCreationOptions };
}
