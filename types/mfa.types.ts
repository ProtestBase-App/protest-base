import type { User } from '@/types/auth.types';
import type { PasskeyCreationOptions, PasskeyRequestOptions } from '@/types/passkey.types';

export type MfaCodeMethod = 'totp' | 'recovery';

/** 403 MFA_REQUIRED at login: the account has a factor, so the password was only the first step. */
export interface MfaChallenge {
  challengeId: string;
  /** The account's confirmed factors: 'totp' and/or 'webauthn'. Recovery codes work for every account. */
  methods: string[];
  /** Seconds the challenge stays valid. */
  expiresIn: number;
}

/** 403 MFA_ENROLLMENT_REQUIRED at login: the policy requires a factor this account doesn't have yet. */
export interface MfaEnrollment {
  enrollmentToken: string;
  methods: string[];
  /** Seconds the enrolment stays valid. */
  expiresIn: number;
}

export type MfaSecondStep =
  { kind: 'challenge'; challenge: MfaChallenge } | { kind: 'enroll'; enrollment: MfaEnrollment };

/** POST /auth/mfa/enroll/totp/setup. Holds the secret: never log any of it. */
export interface TotpSetup {
  methodId: string;
  /** otpauth://totp/… */
  otpauthUri: string;
  /** The QR code of otpauthUri as a PNG data URI, for scanning with another device. */
  qrDataUri: string;
  /** The secret in base32, for typing into an authenticator by hand. */
  manualKey: string;
}

/** What /auth/mfa/verify and the enrolment confirm sign in with: the login payload plus the factor. */
export interface MfaSignInData {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  refreshExpiresIn: number;
  user: User;
  session: { $id: string };
  secondFactor: 'totp' | 'recovery' | 'webauthn';
  /** After a recovery code: how many unused codes are left. */
  recoveryCodesRemaining?: number;
  /** After enrolment: the recovery codes, shown once. */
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

/** POST /auth/reauth: a single-use proof for one sensitive action, such as deleting the account. */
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
