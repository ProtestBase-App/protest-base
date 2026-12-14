jest.mock('@/utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock('expo-clipboard', () => {
  const { Pressable } = require('react-native');
  return {
    isPasteButtonAvailable: true,
    getStringAsync: jest.fn(),
    ClipboardPasteButton: ({
      onPress,
      testID,
      acceptedContentTypes,
    }: {
      onPress: (payload: unknown) => void;
      testID?: string;
      acceptedContentTypes?: string[];
    }) => (
      <Pressable
        testID={testID}
        accessibilityLabel={(acceptedContentTypes ?? []).join(',')}
        onPress={() => {}}
        {...{ onPaste: onPress }}
      />
    ),
  };
});

import React from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import { ImportLinkStep } from '@/components/instagram-import/ImportLinkStep';
import { OVERLAY_FOCUS_DELAY_MS } from '@/hooks/useOverlayFocus';
import { act, fireEvent, renderWithProviders } from '@/test-utils/render';
import { logger } from '@/utils/logger';

const POST_LINK = 'https://www.instagram.com/p/DAbCdEfGhIj/';

const renderStep = (props: Partial<React.ComponentProps<typeof ImportLinkStep>> = {}) => {
  const onChangeLink = jest.fn();
  const onPasteRefused = jest.fn();
  const onSubmit = jest.fn();
  const utils = renderWithProviders(
    <ImportLinkStep
      link=""
      onChangeLink={onChangeLink}
      onPasteRefused={onPasteRefused}
      onSubmit={onSubmit}
      {...props}
    />
  );
  return { ...utils, onChangeLink, onPasteRefused, onSubmit };
};

describe('ImportLinkStep', () => {
  const platform = Platform.OS;

  afterEach(() => {
    Platform.OS = platform;
    jest.clearAllMocks();
  });

  describe('on iOS, with the paste button of the system', () => {
    beforeEach(() => {
      Platform.OS = 'ios';
    });

    it('accepts text and links, and never reads the clipboard itself', () => {
      const { getByTestId } = renderStep();

      expect(getByTestId('btn-import-paste').props.accessibilityLabel).toBe('plain-text,url');
      expect(Clipboard.getStringAsync).not.toHaveBeenCalled();
    });

    it('fills the field with what the system hands over', () => {
      const { getByTestId, onChangeLink, onPasteRefused } = renderStep();

      fireEvent(getByTestId('btn-import-paste'), 'paste', { type: 'text', text: ` ${POST_LINK} ` });

      expect(onChangeLink).toHaveBeenCalledWith(POST_LINK);
      expect(onPasteRefused).not.toHaveBeenCalled();
      expect(Clipboard.getStringAsync).not.toHaveBeenCalled();
    });

    it('takes only the link out of a longer text', () => {
      const { getByTestId, onChangeLink } = renderStep();

      fireEvent(getByTestId('btn-import-paste'), 'paste', {
        type: 'text',
        text: `My notes, do not share. ${POST_LINK}. More notes.`,
      });

      expect(onChangeLink).toHaveBeenCalledTimes(1);
      expect(onChangeLink).toHaveBeenCalledWith(POST_LINK);
    });

    it.each([
      ['words', 'correct horse battery staple'],
      ['a link to another site', 'https://example.org/reset?token=abc'],
    ])('keeps %s out of the field and says the paste was refused', (_label, text) => {
      const { getByTestId, onChangeLink, onPasteRefused } = renderStep();

      fireEvent(getByTestId('btn-import-paste'), 'paste', { type: 'text', text });

      expect(onChangeLink).not.toHaveBeenCalled();
      expect(onPasteRefused).toHaveBeenCalledTimes(1);
    });

    it('ignores an image, an empty text and a link the system could not read', () => {
      const { getByTestId, onChangeLink, onPasteRefused } = renderStep();
      const paste = getByTestId('btn-import-paste');

      fireEvent(paste, 'paste', { type: 'image', data: 'abc' });
      fireEvent(paste, 'paste', { type: 'text', text: '   ' });
      fireEvent(paste, 'paste', { type: 'text', text: null });

      expect(onChangeLink).not.toHaveBeenCalled();
      expect(onPasteRefused).not.toHaveBeenCalled();
    });
  });

  describe('on Android', () => {
    beforeEach(() => {
      Platform.OS = 'android';
    });

    it('reads the clipboard only when Paste is pressed', async () => {
      (Clipboard.getStringAsync as jest.Mock).mockResolvedValue(POST_LINK);
      const { getByRole, onChangeLink } = renderStep();
      expect(Clipboard.getStringAsync).not.toHaveBeenCalled();

      const paste = getByRole('button', { name: 'Paste' });
      expect(paste.props.accessibilityHint).toBe('Pastes the link you copied');
      await act(async () => {
        fireEvent.press(paste);
      });

      expect(Clipboard.getStringAsync).toHaveBeenCalledTimes(1);
      expect(onChangeLink).toHaveBeenCalledWith(POST_LINK);
    });

    it('keeps clipboard text with no Instagram link out of the field and says so', async () => {
      (Clipboard.getStringAsync as jest.Mock).mockResolvedValue('correct horse battery staple');
      const { getByTestId, onChangeLink, onPasteRefused } = renderStep();

      await act(async () => {
        fireEvent.press(getByTestId('btn-import-paste'));
      });

      expect(onChangeLink).not.toHaveBeenCalled();
      expect(onPasteRefused).toHaveBeenCalledTimes(1);
      expect(logger.warn).not.toHaveBeenCalled();
    });

    it('does nothing when the clipboard is empty', async () => {
      (Clipboard.getStringAsync as jest.Mock).mockResolvedValue('');
      const { getByTestId, onChangeLink, onPasteRefused } = renderStep();

      await act(async () => {
        fireEvent.press(getByTestId('btn-import-paste'));
      });

      expect(onChangeLink).not.toHaveBeenCalled();
      expect(onPasteRefused).not.toHaveBeenCalled();
    });

    it('logs no clipboard content when the clipboard cannot be read', async () => {
      (Clipboard.getStringAsync as jest.Mock).mockRejectedValue(new Error(POST_LINK));
      const { getByTestId, onChangeLink, onPasteRefused } = renderStep();

      await act(async () => {
        fireEvent.press(getByTestId('btn-import-paste'));
      });

      expect(onChangeLink).not.toHaveBeenCalled();
      expect(onPasteRefused).not.toHaveBeenCalled();
      expect(JSON.stringify((logger.warn as jest.Mock).mock.calls)).not.toContain('instagram');
    });
  });

  it('shows the field as a link field that submits from the keyboard', () => {
    const { getByTestId, onSubmit, onChangeLink } = renderStep({ link: POST_LINK });
    const field = getByTestId('input-import-link');

    expect(field.props.value).toBe(POST_LINK);
    expect(field.props.keyboardType).toBe('url');
    expect(field.props.autoCapitalize).toBe('none');
    expect(field.props.autoCorrect).toBe(false);
    expect(field.props.placeholder).toBe('https://www.instagram.com/p/…');

    fireEvent.changeText(field, 'x');
    fireEvent(field, 'submitEditing');

    expect(onChangeLink).toHaveBeenCalledWith('x');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('shows the message of the server under the field, reads it with the field and announces it', () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation();
    const { getByText, getByTestId } = renderStep({ errorText: "This link can't be imported." });

    expect(announce).toHaveBeenCalledWith("This link can't be imported.");
    announce.mockRestore();
    expect(getByText("This link can't be imported.")).toBeTruthy();
    expect(getByTestId('input-import-link').props.accessibilityLabel).toContain(
      "This link can't be imported."
    );
  });

  it('takes the screen reader to the intro only when the step comes back', () => {
    jest.useFakeTimers();
    const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation();

    const first = renderStep();
    act(() => {
      jest.advanceTimersByTime(OVERLAY_FOCUS_DELAY_MS);
    });
    expect(focus).not.toHaveBeenCalled();
    first.unmount();

    renderStep({ focusOnShow: true });
    act(() => {
      jest.advanceTimersByTime(OVERLAY_FOCUS_DELAY_MS);
    });
    expect(focus).toHaveBeenCalledTimes(1);

    focus.mockRestore();
    jest.useRealTimers();
  });
});
