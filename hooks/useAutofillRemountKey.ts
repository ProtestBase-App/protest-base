import { useCallback, useState } from 'react';
import { Platform, TextInput } from 'react-native';
import { useFocusEffect } from 'expo-router';

export const AUTOFILL_REMOUNT_DELAY_MS = 400;

export function useAutofillRemountKey(): number {
  const [key, setKey] = useState(0);

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return undefined;
      const timer = setTimeout(() => {
        if (TextInput.State.currentlyFocusedInput()) return;
        setKey((current) => current + 1);
      }, AUTOFILL_REMOUNT_DELAY_MS);
      return () => clearTimeout(timer);
    }, [])
  );

  return key;
}
