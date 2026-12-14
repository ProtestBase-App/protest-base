import React from 'react';
import { AccessibilityInfo } from 'react-native';

import { ImportReviewBanner } from '@/components/event-form/ImportReviewBanner';
import { OVERLAY_FOCUS_DELAY_MS } from '@/hooks/useOverlayFocus';
import { act, fireEvent, renderWithProviders } from '@/test-utils/render';
import type { ImportReview } from '@/utils/instagramImport';

const quiet: ImportReview = {
  notAnEvent: false,
  pastDatesDropped: false,
  placeLeftOut: false,
  noImage: false,
  unverified: [],
};

describe('ImportReviewBanner', () => {
  let announce: jest.SpyInstance;

  beforeEach(() => {
    announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation();
  });

  afterEach(() => {
    announce.mockRestore();
  });

  it('says where the details come from and asks to check them', () => {
    const { getByText, getByRole, queryByText } = renderWithProviders(
      <ImportReviewBanner review={quiet} unverified={[]} dismissed={false} onDismiss={jest.fn()} />
    );

    expect(getByRole('header', { name: 'Imported from Instagram' })).toBeTruthy();
    expect(getByText('Check every detail against the post before you publish.')).toBeTruthy();
    expect(queryByText('This post may not announce an event.')).toBeNull();
  });

  it('lists each warning of the import', () => {
    const { getByText } = renderWithProviders(
      <ImportReviewBanner
        review={{
          ...quiet,
          notAnEvent: true,
          pastDatesDropped: true,
          placeLeftOut: true,
          noImage: true,
        }}
        unverified={['date', 'time', 'street_address']}
        dismissed={false}
        onDismiss={jest.fn()}
      />
    );

    expect(getByText('This post may not announce an event.')).toBeTruthy();
    expect(getByText('Read from an image, please check: date, time, street')).toBeTruthy();
    expect(getByText('A date that has already passed was left out.')).toBeTruthy();
    expect(
      getByText('The place is outside the countries ProtestBase covers, so it was left out.')
    ).toBeTruthy();
    expect(
      getByText(
        'The post had no image we could use. Add a photo, or the event gets the default image.'
      )
    ).toBeTruthy();
  });

  it('announces itself once to a screen reader, with its warnings', () => {
    const { rerender } = renderWithProviders(
      <ImportReviewBanner
        review={{ ...quiet, notAnEvent: true }}
        unverified={[]}
        dismissed={false}
        onDismiss={jest.fn()}
      />
    );
    rerender(
      <ImportReviewBanner
        review={{ ...quiet, notAnEvent: true }}
        unverified={['date']}
        dismissed={false}
        onDismiss={jest.fn()}
      />
    );

    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith(
      'Imported from Instagram Check every detail against the post before you publish. This post may not announce an event.'
    );
  });

  it('has a button that says the details were checked', () => {
    const onDismiss = jest.fn();
    const { getByRole } = renderWithProviders(
      <ImportReviewBanner review={quiet} unverified={[]} dismissed={false} onDismiss={onDismiss} />
    );

    const button = getByRole('button', { name: 'I checked' });
    expect(button.props.accessibilityHint).toBe('Hides this notice and the reminders to check');
    fireEvent.press(button);

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('shrinks to one quiet line once checked, and takes the screen reader there', () => {
    jest.useFakeTimers();
    const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation();
    const { rerender, getByTestId, queryByTestId, queryByRole } = renderWithProviders(
      <ImportReviewBanner
        review={{ ...quiet, notAnEvent: true }}
        unverified={['date']}
        dismissed={false}
        onDismiss={jest.fn()}
      />
    );

    rerender(
      <ImportReviewBanner
        review={{ ...quiet, notAnEvent: true }}
        unverified={['date']}
        dismissed
        onDismiss={jest.fn()}
      />
    );
    act(() => {
      jest.advanceTimersByTime(OVERLAY_FOCUS_DELAY_MS);
    });

    expect(queryByTestId('import-review-banner')).toBeNull();
    expect(queryByRole('button')).toBeNull();
    expect(getByTestId('import-origin')).toBeTruthy();
    expect(focus).toHaveBeenCalledTimes(1);
    expect(focus.mock.calls[0][1]).toBe('focus');

    focus.mockRestore();
    jest.useRealTimers();
  });

  it('stays quiet when it opens already checked', () => {
    const { getByText } = renderWithProviders(
      <ImportReviewBanner review={quiet} unverified={[]} dismissed onDismiss={jest.fn()} />
    );

    expect(getByText('Imported from Instagram')).toBeTruthy();
    expect(announce).not.toHaveBeenCalled();
  });
});
