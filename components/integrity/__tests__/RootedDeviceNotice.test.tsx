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

import React from 'react';
import { Platform } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { RootedDeviceNotice } from '@/components/integrity/RootedDeviceNotice';

describe('RootedDeviceNotice', () => {
  const originalOS = Platform.OS;

  afterEach(() => {
    Platform.OS = originalOS;
    jest.clearAllMocks();
  });

  it('talks about root on Android', () => {
    Platform.OS = 'android';
    render(<RootedDeviceNotice visible onDismiss={jest.fn()} />);

    expect(screen.getByText('integrity.rooted.androidTitle')).toBeTruthy();
    expect(screen.getByText('integrity.rooted.androidMessage')).toBeTruthy();
  });

  it('talks about a jailbreak on iOS', () => {
    Platform.OS = 'ios';
    render(<RootedDeviceNotice visible onDismiss={jest.fn()} />);

    expect(screen.getByText('integrity.rooted.iosTitle')).toBeTruthy();
    expect(screen.getByText('integrity.rooted.iosMessage')).toBeTruthy();
  });

  it('closes through the button', () => {
    const onDismiss = jest.fn();
    render(<RootedDeviceNotice visible onDismiss={onDismiss} />);

    fireEvent.press(screen.getByTestId('rooted-device-notice-dismiss'));

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('renders nothing when hidden', () => {
    render(<RootedDeviceNotice visible={false} onDismiss={jest.fn()} />);

    expect(screen.queryByTestId('rooted-device-notice')).toBeNull();
  });
});
