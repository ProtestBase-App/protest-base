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

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { DeviceBlockedScreen } from '@/components/integrity/DeviceBlockedScreen';

describe('DeviceBlockedScreen', () => {
  it('explains why the app is closed', () => {
    render(<DeviceBlockedScreen onRetry={jest.fn(() => Promise.resolve())} />);

    expect(screen.getByText('integrity.blocked.title')).toBeTruthy();
    expect(screen.getByText('integrity.blocked.message')).toBeTruthy();
    expect(screen.getByText('common.tryAgain')).toBeTruthy();
  });

  it('retries and can retry again after a failed attempt', async () => {
    const onRetry = jest
      .fn<Promise<void>, []>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(undefined);
    render(<DeviceBlockedScreen onRetry={onRetry} />);

    await act(async () => {
      fireEvent.press(screen.getByTestId('device-blocked-retry'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('device-blocked-retry'));
    });

    expect(onRetry).toHaveBeenCalledTimes(2);
  });
});
