jest.mock('@/hooks/useColorScheme', () => ({
  useColorScheme: jest.fn(() => 'light'),
}));

jest.mock('@/utils/i18n', () => ({
  t: (key: string) => key,
}));

jest.mock('@expo/vector-icons/Ionicons', () => {
  const React = require('react');
  return (props: any) => React.createElement('Ionicons', props);
});

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children, ...props }: any) => {
    const React = require('react');
    const { View } = require('react-native');
    return React.createElement(View, props, children);
  },
}));

const mockUseDeviceIntegrity = jest.fn();
jest.mock('@/context/DeviceIntegrityProvider', () => ({
  useDeviceIntegrity: () => mockUseDeviceIntegrity(),
}));

const mockUseDeviceChecksOff = jest.fn(() => false);
const mockRefreshConfig = jest.fn(() => Promise.resolve());
jest.mock('@/context/VersionCheckProvider', () => ({
  useDeviceChecksOff: () => mockUseDeviceChecksOff(),
  useVersionCheck: () => ({ refreshConfig: mockRefreshConfig }),
}));

import React, { useEffect } from 'react';
import { Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { DeviceIntegrityGate } from '@/components/integrity/DeviceIntegrityGate';
import { RETRY_COOLDOWN_MS } from '@/components/integrity/DeviceBlockedScreen';

const mockRecheck = jest.fn(() => Promise.resolve());
const mockDismiss = jest.fn();
const mountCount = { value: 0 };

function AppContent() {
  useEffect(() => {
    mountCount.value += 1;
  }, []);
  return <Text>App Content</Text>;
}

function integrity(status: string, rootedNoticeVisible = false) {
  return {
    status,
    rootedNoticeVisible,
    recheck: mockRecheck,
    dismissRootedNotice: mockDismiss,
  };
}

function renderGate() {
  return render(
    <DeviceIntegrityGate>
      <AppContent />
    </DeviceIntegrityGate>
  );
}

describe('DeviceIntegrityGate', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mountCount.value = 0;
    mockUseDeviceChecksOff.mockReturnValue(false);
  });

  it('shows the loader and not the app while the first check runs', () => {
    mockUseDeviceIntegrity.mockReturnValue(integrity('checking'));

    renderGate();

    expect(screen.queryByText('App Content')).toBeNull();
    expect(screen.queryByTestId('device-blocked-screen')).toBeNull();
  });

  it('shows the app when the phone is clean', () => {
    mockUseDeviceIntegrity.mockReturnValue(integrity('ok'));

    renderGate();

    expect(screen.getByText('App Content')).toBeTruthy();
    expect(screen.queryByTestId('rooted-device-notice')).toBeNull();
  });

  it('blocks the whole app on an active attack', () => {
    mockUseDeviceIntegrity.mockReturnValue(integrity('blocked'));

    renderGate();

    expect(screen.getByTestId('device-blocked-screen')).toBeTruthy();
    expect(screen.getByText('integrity.blocked.title')).toBeTruthy();
    expect(screen.queryByText('App Content')).toBeNull();
  });

  it('checks the phone and the app config again from the blocked screen', async () => {
    jest.useFakeTimers();
    mockUseDeviceIntegrity.mockReturnValue(integrity('blocked'));
    renderGate();

    await act(async () => {
      fireEvent.press(screen.getByTestId('device-blocked-retry'));
    });
    await act(async () => {
      jest.advanceTimersByTime(RETRY_COOLDOWN_MS);
    });

    expect(mockRecheck).toHaveBeenCalledTimes(1);
    expect(mockRefreshConfig).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });

  it('keeps the app open with a notice on a rooted phone', () => {
    mockUseDeviceIntegrity.mockReturnValue(integrity('rooted', true));

    renderGate();

    expect(screen.getByText('App Content')).toBeTruthy();
    expect(screen.getByTestId('rooted-device-notice')).toBeTruthy();
    fireEvent.press(screen.getByTestId('rooted-device-notice-dismiss'));
    expect(mockDismiss).toHaveBeenCalledTimes(1);
  });

  it('lets everything through when the backend switches the checks off', () => {
    mockUseDeviceChecksOff.mockReturnValue(true);
    mockUseDeviceIntegrity.mockReturnValue(integrity('blocked'));

    renderGate();

    expect(screen.getByText('App Content')).toBeTruthy();
    expect(screen.queryByTestId('device-blocked-screen')).toBeNull();
  });

  it('keeps the app mounted when a later check changes between ok and rooted', () => {
    mockUseDeviceIntegrity.mockReturnValue(integrity('ok'));
    const view = renderGate();

    mockUseDeviceIntegrity.mockReturnValue(integrity('rooted', true));
    view.rerender(
      <DeviceIntegrityGate>
        <AppContent />
      </DeviceIntegrityGate>
    );
    mockUseDeviceIntegrity.mockReturnValue(integrity('ok'));
    view.rerender(
      <DeviceIntegrityGate>
        <AppContent />
      </DeviceIntegrityGate>
    );

    expect(mountCount.value).toBe(1);
  });
});
