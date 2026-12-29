import React from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { ImportProgressStep } from '@/components/instagram-import/ImportProgressStep';
import { OVERLAY_FOCUS_DELAY_MS } from '@/hooks/useOverlayFocus';
import { act, renderWithProviders } from '@/test-utils/render';

describe('ImportProgressStep', () => {
  const platform = Platform.OS;
  let announce: jest.SpyInstance;
  let focus: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation();
    focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation();
  });

  afterEach(() => {
    Platform.OS = platform;
    announce.mockRestore();
    focus.mockRestore();
    jest.useRealTimers();
  });

  it('shows the stage, how long it takes and that the screen can be left', () => {
    const { getByText, queryByTestId } = renderWithProviders(
      <ImportProgressStep stage="fetching" />
    );

    expect(getByText('Fetching the post…')).toBeTruthy();
    expect(getByText('This usually takes less than a minute.')).toBeTruthy();
    expect(
      getByText(
        'You can leave this screen. Paste the same link again within 24 hours to pick it up.'
      )
    ).toBeTruthy();
    expect(queryByTestId('import-offline')).toBeNull();
  });

  it('takes the screen reader to the stage line when the step appears', () => {
    renderWithProviders(<ImportProgressStep stage="fetching" />);

    act(() => {
      jest.advanceTimersByTime(OVERLAY_FOCUS_DELAY_MS);
    });

    expect(focus).toHaveBeenCalledTimes(1);
    expect(announce).not.toHaveBeenCalled();
  });

  it('announces a new stage on iOS, once', () => {
    Platform.OS = 'ios';
    const { rerender, getByText } = renderWithProviders(<ImportProgressStep stage="fetching" />);

    rerender(<ImportProgressStep stage="reading" />);
    rerender(<ImportProgressStep stage="reading" offline />);

    expect(getByText('Reading the post…')).toBeTruthy();
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('Reading the post…');
  });

  it('leaves the announcement to the live region on Android', () => {
    Platform.OS = 'android';
    const { rerender, getByTestId } = renderWithProviders(<ImportProgressStep stage="fetching" />);

    rerender(<ImportProgressStep stage="reading" />);

    expect(getByTestId('import-stage').props.accessibilityLiveRegion).toBe('polite');
    expect(announce).not.toHaveBeenCalled();
  });

  it('says so when the phone is offline', () => {
    const { getByTestId } = renderWithProviders(<ImportProgressStep stage="reading" offline />);

    expect(getByTestId('import-offline')).toBeTruthy();
  });
});
