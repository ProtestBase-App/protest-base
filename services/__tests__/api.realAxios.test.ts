import axios, {
  AxiosError,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import * as SecureStore from 'expo-secure-store';
import api, {
  markSessionActive,
  setTokenExpirationCallback,
  type SessionEndReason,
} from '@/services/api';
import { SECURE_STORE_KEYS } from '@/constants/StorageConfig';
import {
  createSessionKeyAsync,
  createSessionKeyProofAsync,
  deleteSessionKeyAsync,
} from '@/modules/session-key';

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    __store: store,
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      store.delete(key);
    }),
  };
});

jest.mock('expo-constants', () => {
  const Constants = {
    expoConfig: { extra: { apiBaseUrl: 'https://api.example.com', apiKey: 'test-api-key' } },
  };
  return { __esModule: true, default: Constants, ...Constants };
});

jest.mock('@/utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock('@/utils/appVersion', () => ({
  __esModule: true,
  getInstalledAppVersion: jest.fn(() => '1.2.3'),
}));

const secureStore = jest.requireMock('expo-secure-store') as { __store: Map<string, string> };

const apiAdapter = api.defaults.adapter;
const plainAxiosAdapter = axios.defaults.adapter;

function reply(
  config: InternalAxiosRequestConfig,
  status: number,
  data: unknown
): Promise<AxiosResponse> {
  const response: AxiosResponse = { data, status, statusText: '', headers: {}, config };
  if (status >= 200 && status < 300) return Promise.resolve(response);
  return Promise.reject(
    new AxiosError(
      `Request failed with status code ${status}`,
      AxiosError.ERR_BAD_REQUEST,
      config,
      null,
      response
    )
  );
}

function sentAuthorization(config: InternalAxiosRequestConfig): string {
  return String(config.headers.get('Authorization'));
}

async function seedSession(accessToken: string, refreshToken: string): Promise<void> {
  await SecureStore.setItemAsync(SECURE_STORE_KEYS.ACCESS_TOKEN, accessToken);
  await SecureStore.setItemAsync(SECURE_STORE_KEYS.REFRESH_TOKEN, refreshToken);
  await SecureStore.setItemAsync(SECURE_STORE_KEYS.SESSION_ID, 'session-1');
}

function nextSessionEnd(): Promise<SessionEndReason | undefined> {
  return new Promise((resolve) => setTokenExpirationCallback(resolve));
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('services/api.ts with real axios', () => {
  afterEach(() => {
    secureStore.__store.clear();
    api.defaults.adapter = apiAdapter;
    axios.defaults.adapter = plainAxiosAdapter;
    setTokenExpirationCallback(() => {});
    markSessionActive();
  });

  it('ends the session when a request sent with the token gets 403 ACCOUNT_DISABLED', async () => {
    await seedSession('access-1', 'refresh-1');
    const sent: string[] = [];
    api.defaults.adapter = (config) => {
      sent.push(sentAuthorization(config));
      return reply(config, 403, { success: false, code: 'ACCOUNT_DISABLED', error: 'Disabled' });
    };

    const ended = nextSessionEnd();
    const request = api.get('/organizer/events');
    const outcome = await Promise.race([
      ended.then((reason) => ({ ended: reason })),
      request.then(
        () => ({ settled: 'resolved' }),
        (error: AxiosError<{ code?: string }>) => ({ settled: error.response?.data?.code })
      ),
    ]);

    expect(outcome).toEqual({ ended: 'account_disabled' });
    expect(sent).toEqual(['Bearer access-1']);
    expect(secureStore.__store.size).toBe(0);

    const settled = jest.fn();
    request.then(settled, settled);
    await flush();
    expect(settled).not.toHaveBeenCalled();
  });

  it('passes 403 ACCOUNT_DISABLED to the caller when the request carried no token', async () => {
    const onSessionEnd = jest.fn();
    setTokenExpirationCallback(onSessionEnd);
    api.defaults.adapter = (config) =>
      reply(config, 403, { success: false, code: 'ACCOUNT_DISABLED', error: 'Disabled' });

    await expect(api.post('/auth/login', {})).rejects.toMatchObject({
      response: { status: 403, data: { code: 'ACCOUNT_DISABLED' } },
    });
    expect(onSessionEnd).not.toHaveBeenCalled();
  });

  it('words a 400 SUSPICIOUS_CONTENT refusal for the user, whatever the server wrote', async () => {
    const refusedText =
      "Part of the text looks like code, for example ${ or <script, and can't be sent. Remove it and try again.";
    api.defaults.adapter = (config) =>
      reply(config, 400, {
        success: false,
        code: 'SUSPICIOUS_CONTENT',
        error: 'Request contains suspicious content',
      });

    const failure = await api
      .post('/events', { description: 'x' })
      .catch((error: unknown) => error);

    expect(failure).toMatchObject({
      message: refusedText,
      response: { status: 400, data: { code: 'SUSPICIOUS_CONTENT', error: refusedText } },
    });
  });

  it('leaves another 400 as the server wrote it', async () => {
    api.defaults.adapter = (config) =>
      reply(config, 400, { success: false, code: 'VALIDATION_ERROR', error: 'Validation error' });

    const failure = await api.post('/events', {}).catch((error: unknown) => error);

    expect(failure).toMatchObject({
      message: 'Request failed with status code 400',
      response: { status: 400, data: { code: 'VALIDATION_ERROR', error: 'Validation error' } },
    });
  });

  it('passes a wrong password at step-up to the caller once, keeping the session', async () => {
    await seedSession('access-1', 'refresh-1');
    const onSessionEnd = jest.fn();
    setTokenExpirationCallback(onSessionEnd);
    const sent: string[] = [];
    api.defaults.adapter = (config) => {
      sent.push(sentAuthorization(config));
      return reply(config, 401, {
        success: false,
        code: 'INVALID_CREDENTIALS',
        error: 'Invalid email or password',
      });
    };
    const refresh = jest.fn();
    axios.defaults.adapter = refresh;

    await expect(api.post('/auth/reauth', { password: 'wrong' })).rejects.toMatchObject({
      response: { status: 401, data: { code: 'INVALID_CREDENTIALS' } },
    });
    expect(sent).toEqual(['Bearer access-1']);
    expect(refresh).not.toHaveBeenCalled();
    expect(onSessionEnd).not.toHaveBeenCalled();
    expect(secureStore.__store.size).toBe(3);
  });

  it('refreshes an expired token and retries the request with the new one', async () => {
    await seedSession('access-1', 'refresh-1');
    const sent: string[] = [];
    api.defaults.adapter = (config) => {
      const authorization = sentAuthorization(config);
      sent.push(authorization);
      return authorization === 'Bearer access-2'
        ? reply(config, 200, { success: true, data: { events: [] } })
        : reply(config, 401, { success: false, code: 'TOKEN_EXPIRED' });
    };
    const refreshes: { url?: string; apiKey: unknown; body: unknown }[] = [];
    axios.defaults.adapter = (config) => {
      refreshes.push({
        url: config.url,
        apiKey: config.headers.get('x-api-key'),
        body: JSON.parse(String(config.data)),
      });
      return reply(config, 200, {
        success: true,
        data: { accessToken: 'access-2', refreshToken: 'refresh-2' },
      });
    };

    const response = await api.get('/organizer/events');

    expect(response.data).toEqual({ success: true, data: { events: [] } });
    expect(sent).toEqual(['Bearer access-1', 'Bearer access-2']);
    expect(refreshes).toEqual([
      {
        url: 'https://api.example.com/auth/token/refresh',
        apiKey: 'test-api-key',
        body: { refreshToken: 'refresh-1' },
      },
    ]);
    expect(secureStore.__store.get(SECURE_STORE_KEYS.ACCESS_TOKEN)).toBe('access-2');
    expect(secureStore.__store.get(SECURE_STORE_KEYS.REFRESH_TOKEN)).toBe('refresh-2');
  });

  it('retries with the stored token, without refreshing, when a refresh already replaced the one sent', async () => {
    await seedSession('access-1', 'refresh-1');
    const sent: string[] = [];
    api.defaults.adapter = async (config) => {
      const authorization = sentAuthorization(config);
      sent.push(authorization);
      if (authorization === 'Bearer access-1') {
        secureStore.__store.set(SECURE_STORE_KEYS.ACCESS_TOKEN, 'access-2');
        return reply(config, 401, { success: false, code: 'TOKEN_EXPIRED' });
      }
      return reply(config, 200, { success: true, data: { events: [] } });
    };
    const refresh: jest.MockedFunction<AxiosAdapter> = jest.fn();
    axios.defaults.adapter = refresh;

    await expect(api.get('/organizer/events')).resolves.toMatchObject({ status: 200 });
    expect(sent).toEqual(['Bearer access-1', 'Bearer access-2']);
    expect(refresh).not.toHaveBeenCalled();
  });

  describe('session key proofs', () => {
    const mockProof = createSessionKeyProofAsync as jest.Mock;

    afterEach(() => {
      mockProof.mockReset();
      mockProof.mockResolvedValue(null);
    });

    it('sends a new proof on the retry after a refused one, with the same token', async () => {
      await seedSession('access-1', 'refresh-1');
      let signed = 0;
      mockProof.mockImplementation(async () => `proof-${++signed}`);
      const sent: { authorization: string; proof: string }[] = [];
      api.defaults.adapter = (config) => {
        sent.push({
          authorization: sentAuthorization(config),
          proof: String(config.headers.get('DPoP')),
        });
        return sent.length === 1
          ? reply(config, 401, { success: false, code: 'DPOP_PROOF_STALE' })
          : reply(config, 200, { success: true });
      };

      await expect(api.get('/organizations/my')).resolves.toMatchObject({
        data: { success: true },
      });

      expect(sent).toEqual([
        { authorization: 'Bearer access-1', proof: 'proof-1' },
        { authorization: 'Bearer access-1', proof: 'proof-2' },
      ]);
    });

    it('sends a new proof on every refresh attempt and on the replayed request', async () => {
      await seedSession('access-1', 'refresh-1');
      let signed = 0;
      mockProof.mockImplementation(async () => `proof-${++signed}`);
      const refreshProofs: string[] = [];
      axios.defaults.adapter = (config) => {
        refreshProofs.push(String(config.headers.get('DPoP')));
        return refreshProofs.length === 1
          ? reply(config, 401, { success: false, code: 'DPOP_PROOF_REPLAYED' })
          : reply(config, 200, {
              success: true,
              data: { accessToken: 'access-2', refreshToken: 'refresh-2' },
            });
      };
      const requestProofs: string[] = [];
      api.defaults.adapter = (config) => {
        requestProofs.push(String(config.headers.get('DPoP')));
        return requestProofs.length === 1
          ? reply(config, 401, { success: false, code: 'TOKEN_EXPIRED' })
          : reply(config, 200, { success: true });
      };

      await expect(api.get('/organizations/my')).resolves.toMatchObject({
        data: { success: true },
      });

      expect(refreshProofs).toHaveLength(2);
      expect(new Set([...refreshProofs, ...requestProofs]).size).toBe(4);
      expect(secureStore.__store.get(SECURE_STORE_KEYS.REFRESH_TOKEN)).toBe('refresh-2');
    });

    it('stops after one retry when a signed in request keeps getting a stale proof', async () => {
      await seedSession('access-1', 'refresh-1');
      let signed = 0;
      mockProof.mockImplementation(async () => `proof-${++signed}`);
      const onSessionEnd = jest.fn();
      setTokenExpirationCallback(onSessionEnd);
      const sent: string[] = [];
      api.defaults.adapter = (config) => {
        sent.push(String(config.headers.get('DPoP')));
        return reply(config, 401, { success: false, code: 'DPOP_PROOF_STALE' });
      };

      await expect(api.get('/organizations/my')).rejects.toMatchObject({
        response: { status: 401, data: { code: 'DPOP_PROOF_STALE' } },
      });

      expect(sent).toEqual(['proof-1', 'proof-2']);
      expect(onSessionEnd).not.toHaveBeenCalled();
      expect(secureStore.__store.get(SECURE_STORE_KEYS.ACCESS_TOKEN)).toBe('access-1');
    });

    it('gives a refused sign in a new key, then sends it without a proof, then stops', async () => {
      let signed = 0;
      mockProof.mockImplementation(async () => `proof-${++signed}`);
      (createSessionKeyAsync as jest.Mock).mockClear();
      (deleteSessionKeyAsync as jest.Mock).mockClear();
      const onSessionEnd = jest.fn();
      setTokenExpirationCallback(onSessionEnd);
      const sent: (string | null)[] = [];
      api.defaults.adapter = (config) => {
        const proof = config.headers.get('DPoP');
        sent.push(proof ? String(proof) : null);
        return reply(config, 401, { success: false, code: 'DPOP_PROOF_INVALID' });
      };

      await expect(
        api.post('/auth/login', { email: 'a@b.c', password: 'x' }, { sessionKeyProof: true })
      ).rejects.toMatchObject({ response: { status: 401, data: { code: 'DPOP_PROOF_INVALID' } } });

      expect(sent).toEqual(['proof-1', 'proof-2', null]);
      expect(createSessionKeyAsync).toHaveBeenCalledTimes(1);
      expect(deleteSessionKeyAsync).toHaveBeenCalledTimes(1);
      expect(mockProof).toHaveBeenCalledTimes(2);
      expect(onSessionEnd).not.toHaveBeenCalled();
    });
  });
});
