import type { ApiError } from '@/types/auth.types';

interface AuthErrorOptions {
  code?: string;
  status?: number;
  details?: Partial<ApiError>;
}

export class AuthError extends Error {
  readonly code?: string;
  readonly status?: number;
  readonly details: Partial<ApiError>;

  constructor(message: string, { code, status, details }: AuthErrorOptions = {}) {
    super(message);
    Object.setPrototypeOf(this, AuthError.prototype);
    this.name = 'AuthError';
    this.code = code;
    this.status = status;
    this.details = details ?? {};
  }
}

export function toAuthError(error: unknown, fallbackMessage: string): AuthError {
  const response = (error as { response?: { status?: number; data?: Partial<ApiError> } })
    ?.response;
  const body = response?.data ?? {};
  return new AuthError(body.error || fallbackMessage, {
    code: typeof body.code === 'string' ? body.code : undefined,
    status: response?.status,
    details: body,
  });
}
