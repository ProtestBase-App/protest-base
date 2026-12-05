// Mock dependencies before imports
jest.mock('@/services/api', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    delete: jest.fn(),
    interceptors: {
      request: { use: jest.fn() },
      response: { use: jest.fn() },
    },
  },
  markSessionActive: jest.fn(),
  appLanguage: jest.fn(() => 'nl'),
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

import api, { markSessionActive } from '@/services/api';
import * as SecureStore from 'expo-secure-store';
import { AuthError } from '@/utils/authError';
import {
  login,
  logout,
  logoutAll,
  getCurrentUser,
  getCurrentUserSessions,
  forgotPassword,
  deleteAccount,
  storeSession,
} from '@/services/auth.service';
import type { User } from '@/types/auth.types';
import { createSessionKeyAsync, deleteSessionKeyAsync } from '@/modules/session-key';

const mockApi = api as jest.Mocked<typeof api>;
const mockSecureStore = SecureStore as jest.Mocked<typeof SecureStore>;

const mockUser: User = {
  $id: 'user-1',
  email: 'user@example.com',
  name: 'Test User',
  emailVerification: true,
  status: true,
  registration: '2025-01-01T00:00:00Z',
};

describe('auth.service', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  // ============================================================
  // login
  // ============================================================
  describe('login', () => {
    it('stores tokens and returns user on success', async () => {
      mockApi.post.mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            accessToken: 'access-tok',
            refreshToken: 'refresh-tok',
            session: { $id: 'sess-1' },
            user: mockUser,
          },
        },
      });

      const result = await login('user@example.com', 'password123');

      expect(result).toEqual(mockUser);
      expect(mockApi.post).toHaveBeenCalledWith(
        '/auth/login',
        {
          email: 'user@example.com',
          password: 'password123',
        },
        { sessionKeyProof: true }
      );
      expect(mockSecureStore.setItemAsync).toHaveBeenCalledWith(
        'access_token',
        'access-tok',
        expect.any(Object)
      );
      expect(mockSecureStore.setItemAsync).toHaveBeenCalledWith(
        'refresh_token',
        'refresh-tok',
        expect.any(Object)
      );
      expect(mockSecureStore.setItemAsync).toHaveBeenCalledWith(
        'session_id',
        'sess-1',
        expect.any(Object)
      );
      // Re-arms the one-shot sign-out guard, so this session's own end is reported.
      expect(markSessionActive).toHaveBeenCalledTimes(1);
    });

    it('keeps the backend code and body, so the screen can tell a second step from a wrong password', async () => {
      const mfa = { challengeId: 'challenge-1', methods: ['totp'], expiresIn: 300 };
      mockApi.post.mockRejectedValueOnce({
        response: {
          status: 403,
          data: {
            success: false,
            error: 'A second verification step is required. Update the app to continue.',
            code: 'MFA_REQUIRED',
            statusCode: 403,
            mfa,
          },
        },
      });

      const failure = login('user@example.com', 'password123');

      await expect(failure).rejects.toBeInstanceOf(AuthError);
      await expect(failure).rejects.toMatchObject({
        message: 'A second verification step is required. Update the app to continue.',
        code: 'MFA_REQUIRED',
        status: 403,
        details: expect.objectContaining({ mfa }),
      });
      expect(markSessionActive).not.toHaveBeenCalled();
    });

    it('keeps the ACCOUNT_DISABLED code from the login endpoint', async () => {
      mockApi.post.mockRejectedValueOnce({
        response: {
          status: 403,
          data: { success: false, error: 'Account is disabled', code: 'ACCOUNT_DISABLED' },
        },
      });

      await expect(login('user@example.com', 'password123')).rejects.toMatchObject({
        code: 'ACCOUNT_DISABLED',
        status: 403,
      });
    });

    it('throws "Login failed" when accessToken is missing (internal error caught by outer catch)', async () => {
      mockApi.post.mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            // no accessToken
            refreshToken: 'refresh-tok',
            session: { $id: 'sess-1' },
            user: mockUser,
          },
        },
      });

      // Internal throw has no response.data.error → outer catch yields 'Login failed'
      await expect(login('user@example.com', 'password123')).rejects.toThrow('Login failed');
      expect(mockSecureStore.setItemAsync).not.toHaveBeenCalled();
    });

    it('throws "Login failed" when refreshToken is missing (internal error caught by outer catch)', async () => {
      mockApi.post.mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            accessToken: 'access-tok',
            // no refreshToken
            session: { $id: 'sess-1' },
            user: mockUser,
          },
        },
      });

      // Internal throw has no response.data.error → outer catch yields 'Login failed'
      await expect(login('user@example.com', 'password123')).rejects.toThrow('Login failed');
      expect(mockSecureStore.setItemAsync).not.toHaveBeenCalled();
    });

    it('throws "Login failed" when session is missing (internal error caught by outer catch)', async () => {
      mockApi.post.mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            accessToken: 'access-tok',
            refreshToken: 'refresh-tok',
            // no session
            user: mockUser,
          },
        },
      });

      await expect(login('user@example.com', 'password123')).rejects.toThrow('Login failed');
      expect(mockSecureStore.setItemAsync).not.toHaveBeenCalled();
    });

    it('throws "Login failed" when user is missing (internal error caught by outer catch)', async () => {
      mockApi.post.mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            accessToken: 'access-tok',
            refreshToken: 'refresh-tok',
            session: { $id: 'sess-1' },
            // no user
          },
        },
      });

      await expect(login('user@example.com', 'password123')).rejects.toThrow('Login failed');
      expect(mockSecureStore.setItemAsync).not.toHaveBeenCalled();
    });

    it('throws backend error message on API error response', async () => {
      mockApi.post.mockRejectedValueOnce({
        response: { data: { error: 'Invalid credentials' } },
        message: 'Request failed',
      });

      await expect(login('user@example.com', 'wrong-password')).rejects.toThrow(
        'Invalid credentials'
      );
    });

    it('throws "Login failed" when no backend error message available', async () => {
      mockApi.post.mockRejectedValueOnce({ message: 'Network Error' });

      await expect(login('user@example.com', 'password123')).rejects.toThrow('Login failed');
    });

    it('throws "Login failed" on network error without response', async () => {
      mockApi.post.mockRejectedValueOnce(new Error('Network Error'));

      await expect(login('user@example.com', 'password123')).rejects.toThrow('Login failed');
    });

    // Regression: the response interceptor rejects with a RateLimitError that
    // carries `code`/`isRateLimited` but has NO `.response`. login() must forward
    // it intact so the UI can show the rate-limit / lockout message. Before the
    // guarded re-throw, login() collapsed it into a bare Error('Login failed'),
    // silently discarding the signal.
    it('re-throws a rate-limit error from the interceptor without collapsing it', async () => {
      const rateLimitError = Object.assign(
        new Error('Too many requests. Please wait a moment and try again.'),
        { code: 'RATE_LIMIT_EXCEEDED', isRateLimited: true }
      );
      mockApi.post.mockRejectedValueOnce(rateLimitError);

      await expect(login('user@example.com', 'password123')).rejects.toBe(rateLimitError);
    });

    it('re-throws an account-locked error from the interceptor without collapsing it', async () => {
      const lockedError = Object.assign(
        new Error('Too many requests. Please wait a moment and try again.'),
        { code: 'ACCOUNT_LOCKED', isRateLimited: true }
      );
      mockApi.post.mockRejectedValueOnce(lockedError);

      await expect(login('user@example.com', 'password123')).rejects.toBe(lockedError);
    });
  });

  // ============================================================
  // getCurrentUser
  // ============================================================
  describe('getCurrentUser', () => {
    it('returns the user on success', async () => {
      mockApi.get.mockResolvedValueOnce({
        data: { success: true, data: mockUser },
      });

      const result = await getCurrentUser();

      expect(result).toEqual(mockUser);
      expect(mockApi.get).toHaveBeenCalledWith('/auth/user/info');
    });

    it('returns null when error code is NO_TOKEN with statusCode 401', async () => {
      mockApi.get.mockRejectedValueOnce({
        response: { data: { code: 'NO_TOKEN', statusCode: 401, error: 'No token' } },
      });

      const result = await getCurrentUser();

      expect(result).toBeNull();
    });

    it('throws when error code is NO_TOKEN but statusCode is not 401', async () => {
      mockApi.get.mockRejectedValueOnce({
        response: { data: { code: 'NO_TOKEN', statusCode: 403, error: 'Forbidden' } },
      });

      await expect(getCurrentUser()).rejects.toThrow('Forbidden');
    });

    it('throws with backend error message on other errors', async () => {
      mockApi.get.mockRejectedValueOnce({
        response: { data: { code: 'INVALID_TOKEN', error: 'Token invalid' } },
      });

      await expect(getCurrentUser()).rejects.toThrow('Token invalid');
    });

    it('throws "Failed to get user" when no error message available', async () => {
      mockApi.get.mockRejectedValueOnce({});

      await expect(getCurrentUser()).rejects.toThrow('Failed to get user');
    });
  });

  // ============================================================
  // getCurrentUserSessions
  // ============================================================
  describe('getCurrentUserSessions', () => {
    const mockSessionData = {
      total: 1,
      session: [
        {
          $id: 'sess-1',
          $createdAt: '2025-01-01T00:00:00Z',
          $updatedAt: '2025-01-01T00:00:00Z',
          userId: 'user-1',
          expire: '2025-12-31T00:00:00Z',
          provider: 'email',
          providerUid: 'user@example.com',
          providerAccessToken: null,
          providerAccessTokenExpiry: null,
          providerRefreshToken: null,
          ip: '127.0.0.1',
          osCode: 'ios',
          osName: 'iOS',
          osVersion: '17.0',
          clientType: 'mobile',
          clientCode: null,
          clientName: null,
          clientVersion: null,
          clientEngine: null,
          clientEngineVersion: null,
          deviceName: 'iPhone',
          deviceBrand: 'Apple',
          deviceModel: 'iPhone 15',
          countryCode: 'BE',
          countryName: 'Belgium',
          current: true,
          factors: [],
        },
      ],
    };

    it('returns session data on success', async () => {
      mockApi.get.mockResolvedValueOnce({
        data: { success: true, data: mockSessionData },
      });

      const result = await getCurrentUserSessions();

      expect(result).toEqual(mockSessionData);
      expect(mockApi.get).toHaveBeenCalledWith('/auth/user/sessions');
    });

    it('returns null when error code is NO_TOKEN with statusCode 401', async () => {
      mockApi.get.mockRejectedValueOnce({
        response: { data: { code: 'NO_TOKEN', statusCode: 401, error: 'No token' } },
      });

      const result = await getCurrentUserSessions();

      expect(result).toBeNull();
    });

    it('throws with backend error message on other errors', async () => {
      mockApi.get.mockRejectedValueOnce({
        response: { data: { error: 'Session fetch failed' } },
      });

      await expect(getCurrentUserSessions()).rejects.toThrow('Session fetch failed');
    });

    it('throws "Failed to get user sessions" when no error message', async () => {
      mockApi.get.mockRejectedValueOnce({});

      await expect(getCurrentUserSessions()).rejects.toThrow('Failed to get user sessions');
    });
  });

  // ============================================================
  // logout
  // ============================================================
  describe('logout', () => {
    it('calls logout endpoint and clears all tokens', async () => {
      mockApi.post.mockResolvedValueOnce({ data: {} });

      await logout();

      expect(mockApi.post).toHaveBeenCalledWith('/auth/logout');
      expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledWith('access_token');
      expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledWith('refresh_token');
      expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledWith('session_id');
    });

    it('still clears tokens even when logout endpoint fails', async () => {
      mockApi.post.mockRejectedValueOnce(new Error('Network Error'));

      await logout();

      expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledWith('access_token');
      expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledWith('refresh_token');
      expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledWith('session_id');
    });

    it('does not throw even when endpoint returns 401', async () => {
      mockApi.post.mockRejectedValueOnce({
        response: { status: 401, data: { error: 'Already logged out' } },
      });

      await expect(logout()).resolves.toBeUndefined();
      expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledTimes(3);
    });
  });

  // ============================================================
  // logoutAll
  // ============================================================
  describe('logoutAll', () => {
    it('calls logout-all endpoint and clears all tokens', async () => {
      mockApi.post.mockResolvedValueOnce({ data: {} });

      await logoutAll();

      expect(mockApi.post).toHaveBeenCalledWith('/auth/logout-all');
      expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledWith('access_token');
      expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledWith('refresh_token');
      expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledWith('session_id');
    });

    it('still clears tokens even when logout-all endpoint fails', async () => {
      mockApi.post.mockRejectedValueOnce(new Error('Network Error'));

      await logoutAll();

      expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledWith('access_token');
      expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledWith('refresh_token');
      expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledWith('session_id');
    });
  });

  // ============================================================
  // forgotPassword
  // ============================================================
  describe('forgotPassword', () => {
    it('returns success response on success', async () => {
      mockApi.post.mockResolvedValueOnce({
        data: { success: true, data: null, message: 'Reset email sent' },
      });

      const result = await forgotPassword('user@example.com');

      expect(result.success).toBe(true);
      // The app's language travels with the request, so the reset mail is in it.
      expect(mockApi.post).toHaveBeenCalledWith('/auth/forgot-password', {
        email: 'user@example.com',
        lang: 'nl',
      });
    });

    it('throws with backend error message on API error', async () => {
      mockApi.post.mockRejectedValueOnce({
        response: { data: { error: 'Email not found' } },
        message: 'Request failed',
      });

      await expect(forgotPassword('unknown@example.com')).rejects.toThrow('Email not found');
    });

    it('throws "Failed to send password reset email" when no error details', async () => {
      mockApi.post.mockRejectedValueOnce({});

      await expect(forgotPassword('user@example.com')).rejects.toThrow(
        'Failed to send password reset email'
      );
    });

    // Same swallow bug as login(): the interceptor's RateLimitError has no
    // `.response`, so it must be forwarded intact rather than collapsed.
    it('re-throws a rate-limit error from the interceptor without collapsing it', async () => {
      const rateLimitError = Object.assign(
        new Error('Too many requests. Please wait a moment and try again.'),
        { code: 'RATE_LIMIT_EXCEEDED', isRateLimited: true }
      );
      mockApi.post.mockRejectedValueOnce(rateLimitError);

      await expect(forgotPassword('user@example.com')).rejects.toBe(rateLimitError);
    });

    it('re-throws an account-locked error from the interceptor without collapsing it', async () => {
      const lockedError = Object.assign(
        new Error('Too many requests. Please wait a moment and try again.'),
        { code: 'ACCOUNT_LOCKED', isRateLimited: true }
      );
      mockApi.post.mockRejectedValueOnce(lockedError);

      await expect(forgotPassword('user@example.com')).rejects.toBe(lockedError);
    });
  });

  // ============================================================
  // deleteAccount
  // ============================================================
  describe('deleteAccount', () => {
    it('deletes account and clears all tokens on success', async () => {
      mockApi.delete.mockResolvedValueOnce({ data: {} });

      await deleteAccount('password123');

      expect(mockApi.delete).toHaveBeenCalledWith('/auth/account', {
        data: { password: 'password123' },
      });
      expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledWith('access_token');
      expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledWith('refresh_token');
      expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledWith('session_id');
    });

    it('throws with backend error message on API error', async () => {
      mockApi.delete.mockRejectedValueOnce({
        response: { data: { error: 'Account deletion failed' } },
        message: 'Request failed',
      });

      await expect(deleteAccount('password123')).rejects.toThrow('Account deletion failed');
    });

    it('does NOT clear tokens when deletion fails', async () => {
      mockApi.delete.mockRejectedValueOnce({
        response: { data: { error: 'Cannot delete' } },
      });

      await expect(deleteAccount('password123')).rejects.toThrow();
      expect(mockSecureStore.deleteItemAsync).not.toHaveBeenCalled();
    });

    it('throws "Failed to delete account" when no error details', async () => {
      mockApi.delete.mockRejectedValueOnce({});

      await expect(deleteAccount('password123')).rejects.toThrow('Failed to delete account');
    });

    // The response interceptor rewrites rate-limit / lockout responses globally
    // (any endpoint, incl. DELETE /auth/account) into an Error with code/isRateLimited
    // but no `.response`. deleteAccount() must forward it intact so the delete-account
    // screen's rate-limit branch (deleteAccountMessage) is reachable.
    it('re-throws a rate-limit error from the interceptor without collapsing it', async () => {
      const rateLimitError = Object.assign(
        new Error('Too many requests. Please wait a moment and try again.'),
        { code: 'RATE_LIMIT_EXCEEDED', isRateLimited: true }
      );
      mockApi.delete.mockRejectedValueOnce(rateLimitError);

      await expect(deleteAccount('password123')).rejects.toBe(rateLimitError);
      expect(mockSecureStore.deleteItemAsync).not.toHaveBeenCalled();
    });

    it('re-throws an account-locked error from the interceptor without collapsing it', async () => {
      const lockedError = Object.assign(
        new Error('Too many requests. Please wait a moment and try again.'),
        { code: 'ACCOUNT_LOCKED', isRateLimited: true }
      );
      mockApi.delete.mockRejectedValueOnce(lockedError);

      await expect(deleteAccount('password123')).rejects.toBe(lockedError);
      expect(mockSecureStore.deleteItemAsync).not.toHaveBeenCalled();
    });
    it('sends the step-up proof when there is one', async () => {
      mockApi.delete.mockResolvedValueOnce({ data: {} });

      await deleteAccount('password123', 'proof-token');

      expect(mockApi.delete).toHaveBeenCalledWith('/auth/account', {
        data: { password: 'password123', reauthToken: 'proof-token' },
      });
    });

    it('keeps REAUTH_REQUIRED so the screen can ask for a code', async () => {
      mockApi.delete.mockRejectedValueOnce({
        response: {
          status: 403,
          data: { success: false, code: 'REAUTH_REQUIRED', error: 'Confirm your password first' },
        },
      });

      const error = await deleteAccount('password123').catch((e: unknown) => e);

      expect(error).toBeInstanceOf(AuthError);
      expect(error).toMatchObject({ code: 'REAUTH_REQUIRED', status: 403 });
      expect(mockSecureStore.deleteItemAsync).not.toHaveBeenCalled();
    });

    // The screen tells the user the server wasn't reached and retries with the same proof.
    it('passes a network failure through unchanged', async () => {
      const offline = Object.assign(new Error('Network Error'), {
        isAxiosError: true,
        code: 'ERR_NETWORK',
      });
      mockApi.delete.mockRejectedValueOnce(offline);

      await expect(deleteAccount('password123', 'proof-token')).rejects.toBe(offline);
      expect(mockSecureStore.deleteItemAsync).not.toHaveBeenCalled();
    });
  });

  // ============================================================
  // storeSession
  // ============================================================
  describe('storeSession', () => {
    it('stores the tokens, re-arms the session-end alert and returns the user', async () => {
      const user = await storeSession({
        accessToken: 'access',
        refreshToken: 'refresh',
        session: { $id: 'session-1' },
        user: mockUser,
      });

      expect(user).toBe(mockUser);
      expect(mockSecureStore.setItemAsync).toHaveBeenCalledWith(
        'access_token',
        'access',
        expect.any(Object)
      );
      expect(mockSecureStore.setItemAsync).toHaveBeenCalledWith(
        'refresh_token',
        'refresh',
        expect.any(Object)
      );
      expect(mockSecureStore.setItemAsync).toHaveBeenCalledWith(
        'session_id',
        'session-1',
        expect.any(Object)
      );
      expect(markSessionActive).toHaveBeenCalledTimes(1);
    });

    it('stores nothing from an incomplete answer', async () => {
      await expect(
        storeSession({ accessToken: 'access', refreshToken: 'refresh', user: mockUser })
      ).rejects.toThrow('Invalid login response from server');
      await expect(storeSession(undefined)).rejects.toThrow('Invalid login response from server');
      expect(mockSecureStore.setItemAsync).not.toHaveBeenCalled();
      expect(markSessionActive).not.toHaveBeenCalled();
    });
  });

  describe('session key', () => {
    const mockCreateKey = createSessionKeyAsync as jest.Mock;
    const mockDeleteKey = deleteSessionKeyAsync as jest.Mock;
    const signedIn = {
      data: {
        success: true,
        data: {
          accessToken: 'access-tok',
          refreshToken: 'refresh-tok',
          session: { $id: 'sess-1' },
          user: mockUser,
        },
      },
    };

    it('makes a fresh key before the password goes out', async () => {
      mockApi.post.mockResolvedValueOnce(signedIn);

      await login('user@example.com', 'password123');

      expect(mockCreateKey).toHaveBeenCalledTimes(1);
      expect(mockCreateKey.mock.invocationCallOrder[0]).toBeLessThan(
        mockApi.post.mock.invocationCallOrder[0]
      );
    });

    it('still signs in, unbound, when no key can be made', async () => {
      mockCreateKey.mockRejectedValueOnce(new Error('Keystore unavailable'));
      mockApi.post.mockResolvedValueOnce(signedIn);

      await expect(login('user@example.com', 'password123')).resolves.toEqual(mockUser);
    });

    it.each([
      ['logout', () => logout()],
      ['logoutAll', () => logoutAll()],
      ['deleteAccount', () => deleteAccount('password123')],
    ])('deletes the key with the tokens on %s', async (_name, action) => {
      mockApi.post.mockResolvedValue({ data: { success: true } });
      mockApi.delete.mockResolvedValue({ data: { success: true } });

      await action();

      expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledWith('refresh_token');
      expect(mockDeleteKey).toHaveBeenCalledTimes(1);
    });
  });
});
