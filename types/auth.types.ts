import type { InstagramImportFeature } from '@/types/instagramImport.types';

export interface UserFeatures {
  instagramImport?: InstagramImportFeature;
}

export interface User {
  $id: string;
  email: string;
  name: string;
  emailVerification: boolean;
  status: boolean;
  registration: string;
  features?: UserFeatures;
}

export type AuthErrorCode =
  | 'TOKEN_EXPIRED'
  | 'INVALID_TOKEN'
  | 'REFRESH_TOKEN_EXPIRED'
  | 'TOKEN_REUSE_DETECTED'
  | 'SESSION_INVALID'
  | 'SESSION_REPLACED'
  | 'RATE_LIMIT_EXCEEDED'
  | 'NO_TOKEN'
  | 'REFRESH_TOKEN_REVOKED'
  | 'SESSION_EXPIRED'
  | 'INVALID_REFRESH_TOKEN'
  | 'ACCOUNT_LOCKED'
  | 'INVALID_CREDENTIALS'
  | 'PASSWORD_TOO_LONG'
  | 'SUSPICIOUS_CONTENT'
  | 'VALIDATION_ERROR'
  | 'MFA_REQUIRED'
  | 'MFA_ENROLLMENT_REQUIRED'
  | 'MFA_CHALLENGE_INVALID'
  | 'INVALID_MFA_CODE'
  | 'MFA_LOCKED'
  | 'MFA_ALREADY_ENROLLED'
  | 'MFA_METHOD_NOT_FOUND'
  | 'MFA_CODE_REQUIRED'
  | 'REAUTH_REQUIRED'
  | 'MFA_LAST_FACTOR_REQUIRED'
  | 'ACCOUNT_DISABLED';

export interface LoginResponse {
  success: true;
  data: {
    token: string;
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    refreshExpiresIn: number;
    user: User;
    session: { $id: string };
  };
  message: string;
}

export interface RefreshTokenResponse {
  success: true;
  data: {
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    refreshExpiresIn: number;
  };
}

export interface ApiError {
  success: false;
  error: string;
  code?: AuthErrorCode | string;
  statusCode?: number;
  mfa?: Record<string, unknown>;
  attemptsRemaining?: number;
  retryAfter?: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
}

export interface Session {
  $id: string;
  $createdAt: string;
  $updatedAt: string;
  userId: string;
  expire: string;
  provider: string;
  providerUid: string;
  clientName: string | null;
  clientVersion: string | null;
  current: boolean;
  factors: string[];
}

export interface SessionData {
  total: number;
  session: Session[];
}

export type SessionResponse = ApiResponse<SessionData>;
