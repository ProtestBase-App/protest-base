const mockIsProductionApp = jest.fn(() => true);
jest.mock('@/utils/appEnvironment', () => ({
  isProductionApp: () => mockIsProductionApp(),
}));

jest.mock('@/utils/logger', () => ({
  logger: { warn: jest.fn(), info: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import React from 'react';
import { AppState, Text } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { checkDeviceIntegrityAsync } from '@/modules/device-integrity';
import {
  DEVICE_CHECK_TIMEOUT_MS,
  DEVICE_RECHECK_INTERVAL_MS,
  DeviceIntegrityProvider,
  useDeviceIntegrity,
} from '@/context/DeviceIntegrityProvider';
import { STORAGE_KEYS } from '@/constants/StorageConfig';
import { logger } from '@/utils/logger';

const mockCheck = checkDeviceIntegrityAsync as jest.Mock;
const CLEAN = { debuggerAttached: false, hooked: false, tampered: false, rooted: false };
const mutableAppState = AppState as unknown as { currentState: unknown };

function emitAppState(state: string) {
  const spy = AppState.addEventListener as unknown as jest.Mock;
  spy.mock.calls.forEach(([event, handler]: [string, (s: string) => void]) => {
    if (event === 'change') handler(state);
  });
}

const seenStatuses: string[] = [];

function Probe() {
  const { status, rootedNoticeVisible, dismissRootedNotice, recheck } = useDeviceIntegrity();
  seenStatuses.push(status);
  return (
    <>
      <Text testID="status">{status}</Text>
      <Text testID="notice">{rootedNoticeVisible ? 'visible' : 'hidden'}</Text>
      <Text testID="dismiss" onPress={dismissRootedNotice}>
        dismiss
      </Text>
      <Text testID="recheck" onPress={() => void recheck()}>
        recheck
      </Text>
    </>
  );
}

function renderProvider() {
  return render(
    <DeviceIntegrityProvider>
      <Probe />
    </DeviceIntegrityProvider>
  );
}

async function expectStatus(status: string) {
  await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent(status));
}

describe('DeviceIntegrityProvider', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    seenStatuses.length = 0;
    mockIsProductionApp.mockReturnValue(true);
    mockCheck.mockResolvedValue(CLEAN);
    mutableAppState.currentState = 'active';
    await AsyncStorage.clear();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('never calls the native checks outside the production app', async () => {
    mockIsProductionApp.mockReturnValue(false);

    renderProvider();

    expect(screen.getByTestId('status')).toHaveTextContent('ok');
    await act(async () => {
      emitAppState('active');
    });
    expect(mockCheck).not.toHaveBeenCalled();
    expect(AppState.addEventListener).not.toHaveBeenCalled();
  });

  it('starts as checking and opens when nothing is found', async () => {
    renderProvider();

    expect(screen.getByTestId('status')).toHaveTextContent('checking');
    await expectStatus('ok');
  });

  it.each(['debuggerAttached', 'hooked', 'tampered'] as const)('blocks when %s', async (signal) => {
    mockCheck.mockResolvedValue({ ...CLEAN, [signal]: true });

    renderProvider();

    await expectStatus('blocked');
  });

  it('fails open when the native check throws', async () => {
    mockCheck.mockRejectedValue(new Error('not linked'));

    renderProvider();

    await expectStatus('ok');
    expect(logger.warn).toHaveBeenCalledWith('[DeviceIntegrity] Check failed, the app stays open', {
      error: 'not linked',
    });
  });

  it('opens the app when the native check never answers', async () => {
    jest.useFakeTimers();
    mockCheck.mockReturnValue(new Promise(() => undefined));

    renderProvider();
    expect(screen.getByTestId('status')).toHaveTextContent('checking');

    await act(async () => {
      jest.advanceTimersByTime(DEVICE_CHECK_TIMEOUT_MS);
    });

    expect(screen.getByTestId('status')).toHaveTextContent('ok');
    expect(logger.warn).toHaveBeenCalledWith('[DeviceIntegrity] Check failed, the app stays open', {
      error: 'The device check timed out',
    });
  });

  it('keeps a block when a later check throws', async () => {
    mockCheck.mockResolvedValueOnce({ ...CLEAN, hooked: true });
    renderProvider();
    await expectStatus('blocked');

    mockCheck.mockRejectedValueOnce(new Error('flaky'));
    await act(async () => {
      emitAppState('active');
    });

    expect(screen.getByTestId('status')).toHaveTextContent('blocked');
  });

  it('checks again when the app comes back to the foreground', async () => {
    renderProvider();
    await expectStatus('ok');

    mockCheck.mockResolvedValue({ ...CLEAN, debuggerAttached: true });
    await act(async () => {
      emitAppState('background');
    });
    expect(mockCheck).toHaveBeenCalledTimes(1);

    await act(async () => {
      emitAppState('active');
    });
    await expectStatus('blocked');
  });

  it('checks again every interval while active, and skips it in the background', async () => {
    jest.useFakeTimers();
    renderProvider();
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockCheck).toHaveBeenCalledTimes(1);

    mutableAppState.currentState = 'background';
    await act(async () => {
      jest.advanceTimersByTime(DEVICE_RECHECK_INTERVAL_MS);
    });
    expect(mockCheck).toHaveBeenCalledTimes(1);

    mutableAppState.currentState = 'active';
    mockCheck.mockResolvedValue({ ...CLEAN, hooked: true });
    await act(async () => {
      jest.advanceTimersByTime(DEVICE_RECHECK_INTERVAL_MS);
    });
    expect(mockCheck).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('status')).toHaveTextContent('blocked');
  });

  it('never goes back to checking on a later check', async () => {
    renderProvider();
    await expectStatus('ok');

    await act(async () => {
      emitAppState('active');
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('recheck'));
    });

    expect(mockCheck).toHaveBeenCalledTimes(3);
    const firstSettled = seenStatuses.indexOf('ok');
    expect(seenStatuses.slice(firstSettled)).not.toContain('checking');
  });

  it('shows the rooted notice once and remembers the dismissal', async () => {
    mockCheck.mockResolvedValue({ ...CLEAN, rooted: true });
    const { unmount } = renderProvider();

    await expectStatus('rooted');
    await waitFor(() => expect(screen.getByTestId('notice')).toHaveTextContent('visible'));

    fireEvent.press(screen.getByTestId('dismiss'));
    expect(screen.getByTestId('notice')).toHaveTextContent('hidden');
    await waitFor(async () =>
      expect(await AsyncStorage.getItem(STORAGE_KEYS.ROOTED_NOTICE_DISMISSED)).toBe('1')
    );

    unmount();
    renderProvider();
    await expectStatus('rooted');
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByTestId('notice')).toHaveTextContent('hidden');
  });

  it('does not show the rooted notice on a clean phone', async () => {
    renderProvider();

    await expectStatus('ok');
    expect(screen.getByTestId('notice')).toHaveTextContent('hidden');
  });

  it('throws outside the provider', () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Probe />)).toThrow(
      'useDeviceIntegrity must be used within a DeviceIntegrityProvider'
    );
    spy.mockRestore();
  });
});
