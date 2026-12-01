import { Platform, TextInput } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { AUTOFILL_REMOUNT_DELAY_MS, useAutofillRemountKey } from '@/hooks/useAutofillRemountKey';

describe('useAutofillRemountKey', () => {
  const originalOS = Platform.OS;

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    jest.restoreAllMocks();
  });

  function setOS(os: 'android' | 'ios') {
    Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
  }

  it('recreates the fields once on Android after the screen opens', () => {
    setOS('android');
    const { result } = renderHook(() => useAutofillRemountKey());

    expect(result.current).toBe(0);
    act(() => {
      jest.advanceTimersByTime(AUTOFILL_REMOUNT_DELAY_MS);
    });
    expect(result.current).toBe(1);
  });

  it('leaves a field alone while someone is typing in it', () => {
    setOS('android');
    jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue({} as never);
    const { result } = renderHook(() => useAutofillRemountKey());

    act(() => {
      jest.advanceTimersByTime(AUTOFILL_REMOUNT_DELAY_MS);
    });
    expect(result.current).toBe(0);
  });

  it('does nothing on iOS', () => {
    setOS('ios');
    const { result } = renderHook(() => useAutofillRemountKey());

    act(() => {
      jest.advanceTimersByTime(AUTOFILL_REMOUNT_DELAY_MS * 2);
    });
    expect(result.current).toBe(0);
  });
});
