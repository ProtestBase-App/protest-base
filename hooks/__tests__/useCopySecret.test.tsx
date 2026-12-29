jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('@/utils/i18n', () => ({ t: jest.fn((key: string) => key) }));
jest.mock('@/utils/logger', () => ({ logger: { warn: jest.fn() } }));

import { AccessibilityInfo, Alert } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import {
  COPIED_LABEL_MS,
  SECRET_CLIPBOARD_LIFETIME_MS,
  useCopySecret,
} from '@/hooks/useCopySecret';
import { logger } from '@/utils/logger';

const mockSetString = Clipboard.setStringAsync as jest.Mock;

describe('useCopySecret', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-02T12:00:00Z') });
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    mockSetString.mockReset();
  });

  it('copies as a secret: hidden from previews, kept on this device, and gone after a while', async () => {
    mockSetString.mockResolvedValueOnce(true);
    const { result } = renderHook(() => useCopySecret('Key copied'));

    await act(() => result.current.copy('AAAABBBBCCCCDDDD'));

    expect(mockSetString).toHaveBeenCalledWith('AAAABBBBCCCCDDDD', {
      android: { isSensitive: true },
      ios: {
        localOnly: true,
        expiresAt: new Date(Date.now() + SECRET_CLIPBOARD_LIFETIME_MS),
      },
    });
  });

  it('says it was copied for a moment, out loud too, then goes back', async () => {
    mockSetString.mockResolvedValueOnce(true);
    const { result } = renderHook(() => useCopySecret('Key copied'));

    await act(() => result.current.copy('AAAABBBBCCCCDDDD'));

    expect(result.current.copied).toBe(true);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Key copied');
    act(() => {
      jest.advanceTimersByTime(COPIED_LABEL_MS);
    });
    expect(result.current.copied).toBe(false);
  });

  it('keeps the copied state for the full time after a second copy', async () => {
    mockSetString.mockResolvedValue(true);
    const { result } = renderHook(() => useCopySecret('Key copied'));

    await act(() => result.current.copy('AAAABBBBCCCCDDDD'));
    act(() => {
      jest.advanceTimersByTime(COPIED_LABEL_MS - 500);
    });
    await act(() => result.current.copy('AAAABBBBCCCCDDDD'));
    act(() => {
      jest.advanceTimersByTime(COPIED_LABEL_MS - 500);
    });

    expect(result.current.copied).toBe(true);
  });

  it('tells the person when the clipboard refuses the text', async () => {
    mockSetString.mockResolvedValueOnce(false);
    const { result } = renderHook(() => useCopySecret('Key copied'));

    let copied = true;
    await act(async () => {
      copied = await result.current.copy('AAAABBBBCCCCDDDD');
    });

    expect(copied).toBe(false);
    expect(result.current.copied).toBe(false);
    expect(Alert.alert).toHaveBeenCalledWith('common.error', 'mfa.copyFailed');
  });

  it('logs a failure without the copied text', async () => {
    mockSetString.mockRejectedValueOnce(new TypeError('AAAABBBBCCCCDDDD'));
    const { result } = renderHook(() => useCopySecret('Key copied'));

    await act(() => result.current.copy('AAAABBBBCCCCDDDD'));

    expect(Alert.alert).toHaveBeenCalledWith('common.error', 'mfa.copyFailed');
    expect(JSON.stringify((logger.warn as jest.Mock).mock.calls)).not.toContain('AAAABBBB');
  });
});
