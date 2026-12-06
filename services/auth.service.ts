import api, { appLanguage, markSessionActive } from '@/services/api';
import * as SecureStore from 'expo-secure-store';
import type {
  User,
  LoginResponse,
  ApiError,
  SessionData,
  SessionResponse,
} from '@/types/auth.types';
import { SECURE_STORE_KEYS } from '@/constants/StorageConfig';
import { isNetworkError } from '@/utils/networkError';
import { SECURE_STORE_OPTIONS } from '@/utils/secureStoreOptions';
import { toAuthError } from '@/utils/authError';
import { deleteSessionKey, startSessionKey } from '@/services/sessionKey';

interface SessionPayload {
  accessToken?: string;
  refreshToken?: string;
  session?: { $id?: string };
  user?: User;
}

export const storeSession = async (data: SessionPayload | undefined): Promise<User> => {
  if (!data?.accessToken || !data?.refreshToken || !data?.session?.$id || !data?.user) {
    throw new Error('Invalid login response from server');
  }

  await SecureStore.setItemAsync(
    SECURE_STORE_KEYS.ACCESS_TOKEN,
    data.accessToken,
    SECURE_STORE_OPTIONS
  );
  await SecureStore.setItemAsync(
    SECURE_STORE_KEYS.REFRESH_TOKEN,
    data.refreshToken,
    SECURE_STORE_OPTIONS
  );
  await SecureStore.setItemAsync(
    SECURE_STORE_KEYS.SESSION_ID,
    data.session.$id,
    SECURE_STORE_OPTIONS
  );
  markSessionActive();

  return data.user;
};

export const clearStoredSession = async (): Promise<void> => {
  await SecureStore.deleteItemAsync(SECURE_STORE_KEYS.ACCESS_TOKEN);
  await SecureStore.deleteItemAsync(SECURE_STORE_KEYS.REFRESH_TOKEN);
  await SecureStore.deleteItemAsync(SECURE_STORE_KEYS.SESSION_ID);
  await deleteSessionKey();
};

export const login = async (email: string, password: string): Promise<User> => {
  try {
    await startSessionKey();
    const response = await api.post<LoginResponse>(
      '/auth/login',
      { email, password },
      { sessionKeyProof: true }
    );

    return await storeSession(response.data?.data);
  } catch (error: any) {
    if (
      error?.isRateLimited ||
      error?.code === 'RATE_LIMIT_EXCEEDED' ||
      error?.code === 'ACCOUNT_LOCKED'
    ) {
      throw error;
    }
    throw toAuthError(error, 'Login failed');
  }
};

export const getCurrentUser = async (): Promise<User | null> => {
  try {
    const response = await api.get<{ success: true; data: User }>('/auth/user/info');
    return response.data.data;
  } catch (error: any) {
    if (isNetworkError(error)) {
      throw error;
    }
    const apiError = error.response?.data as ApiError;
    if (apiError?.code === 'NO_TOKEN' && apiError?.statusCode === 401) {
      return null;
    }
    throw new Error(apiError?.error || 'Failed to get user');
  }
};

export const getCurrentUserSessions = async (): Promise<SessionData | null> => {
  try {
    const response = await api.get<SessionResponse>('/auth/user/sessions');
    return response.data.data;
  } catch (error: any) {
    if (isNetworkError(error)) {
      throw error;
    }
    const apiError = error.response?.data as ApiError;
    if (apiError?.code === 'NO_TOKEN' && apiError?.statusCode === 401) {
      return null;
    }
    throw new Error(apiError?.error || 'Failed to get user sessions');
  }
};

export const logout = async (): Promise<void> => {
  try {
    await api.post('/auth/logout');
  } catch (error) {
  } finally {
    await clearStoredSession();
  }
};

export const logoutAll = async (): Promise<void> => {
  try {
    await api.post('/auth/logout-all');
  } catch (error) {
  } finally {
    await clearStoredSession();
  }
};

export const forgotPassword = async (
  email: string
): Promise<{ success: true; data: Record<string, unknown>; message?: string }> => {
  try {
    const response = await api.post<{
      success: true;
      data: Record<string, unknown>;
      message?: string;
    }>('/auth/forgot-password', { email, lang: appLanguage() });
    return response.data;
  } catch (error: any) {
    if (
      error?.isRateLimited ||
      error?.code === 'RATE_LIMIT_EXCEEDED' ||
      error?.code === 'ACCOUNT_LOCKED'
    ) {
      throw error;
    }
    const apiError = error.response?.data as ApiError;
    throw new Error(apiError?.error || 'Failed to send password reset email');
  }
};

export const deleteAccount = async (password: string, reauthToken?: string): Promise<void> => {
  try {
    await api.delete('/auth/account', {
      data: reauthToken ? { password, reauthToken } : { password },
    });
    await clearStoredSession();
  } catch (error: any) {
    if (
      error?.isRateLimited ||
      error?.code === 'RATE_LIMIT_EXCEEDED' ||
      error?.code === 'ACCOUNT_LOCKED'
    ) {
      throw error;
    }
    if (isNetworkError(error)) throw error;
    const apiError = error.response?.data as ApiError;
    if (apiError?.code === 'INVALID_CREDENTIALS') {
      throw new Error('INVALID_CREDENTIALS');
    }
    throw toAuthError(error, 'Failed to delete account');
  }
};
