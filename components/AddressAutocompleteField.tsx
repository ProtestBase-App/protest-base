import React, { useEffect, useRef, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Keyboard,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { useColorScheme } from '@/hooks/useColorScheme';
import { DROPDOWN_HEADROOM } from '@/utils/keyboardReveal';
import { getThemeColors } from '@/utils/themeColors';
import { Typography, Spacing, BorderRadius } from '@/constants/DesignTokens';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import {
  searchAddress,
  AddressSearchError,
  type AddressSuggestion,
  type AddressCountryCode,
  type AddressLang,
} from '@/services/address.service';
import { t } from '@/utils/i18n';

const MIN_QUERY_LENGTH = 3;
const MAX_VISIBLE_RESULTS = 8;
const BLUR_SIGNAL_DELAY_MS = 120;

type SearchStatus = 'idle' | 'searching' | 'no_results' | 'error' | 'unavailable';

export interface AddressAutocompleteFieldProps {
  value: string;
  countryCode: AddressCountryCode | null;
  lang?: AddressLang;
  postalCode?: string;
  onSelect: (suggestion: AddressSuggestion) => void;
  onClear: () => void;
  onEdit?: () => void;
  onFocusChange?: (focused: boolean) => void;
  title: string;
  placeholder: string;
  searchingText: string;
  noResultsText: string;
  errorText: string;
  unavailableText: string;
  clearAccessibilityLabel: string;
  testID?: string;
  otherStyles?: StyleProp<ViewStyle>;
}

export default function AddressAutocompleteField({
  value,
  countryCode,
  lang,
  postalCode,
  onSelect,
  onClear,
  onEdit,
  onFocusChange,
  title,
  placeholder,
  searchingText,
  noResultsText,
  errorText,
  unavailableText,
  clearAccessibilityLabel,
  testID,
  otherStyles,
}: AddressAutocompleteFieldProps) {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);

  const [query, setQuery] = useState(value);
  const [dirty, setDirty] = useState(false);
  const [results, setResults] = useState<AddressSuggestion[]>([]);
  const [status, setStatus] = useState<SearchStatus>('idle');
  const [isFocused, setIsFocused] = useState(false);

  const seqRef = useRef(0);
  const blurTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onFocusChangeRef = useRef(onFocusChange);
  const isFocusedRef = useRef(false);
  useEffect(() => {
    onFocusChangeRef.current = onFocusChange;
  });
  useEffect(() => {
    return () => {
      if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current);
      if (isFocusedRef.current) onFocusChangeRef.current?.(false);
    };
  }, []);

  const handleFocus = () => {
    if (blurTimeoutRef.current) {
      clearTimeout(blurTimeoutRef.current);
      blurTimeoutRef.current = null;
    }
    setIsFocused(true);
    isFocusedRef.current = true;
    onFocusChange?.(true);
  };

  const handleBlur = () => {
    blurTimeoutRef.current = setTimeout(() => {
      setIsFocused(false);
      isFocusedRef.current = false;
      onFocusChange?.(false);
    }, BLUR_SIGNAL_DELAY_MS);
  };

  const debouncedQuery = useDebouncedValue(query, 300);

  useEffect(() => {
    setQuery(value);
    setDirty(false);
    setResults([]);
    setStatus('idle');
    seqRef.current++;
  }, [value]);

  useEffect(() => {
    const trimmed = debouncedQuery.trim();
    if (!dirty || !countryCode || trimmed.length < MIN_QUERY_LENGTH) {
      setResults([]);
      setStatus('idle');
      return;
    }

    const seq = ++seqRef.current;
    const controller = new AbortController();
    setStatus('searching');
    setResults([]);

    void (async () => {
      try {
        const data = await searchAddress(trimmed, countryCode, lang, postalCode, controller.signal);
        if (seq !== seqRef.current) return;
        setResults(data);
        setStatus(data.length === 0 ? 'no_results' : 'idle');
      } catch (err) {
        if (seq !== seqRef.current) return;
        const e = err as { code?: string; name?: string };
        if (e?.code === 'ERR_CANCELED' || e?.name === 'CanceledError' || e?.name === 'AbortError') {
          return;
        }
        const kind = err instanceof AddressSearchError ? err.kind : 'generic';
        setResults([]);
        setStatus(kind === 'generic' ? 'error' : 'unavailable');
      }
    })();

    return () => controller.abort();
  }, [debouncedQuery, dirty, countryCode, lang, postalCode]);

  const handleChangeText = (text: string) => {
    setQuery(text);
    setDirty(true);
    onEdit?.();
  };

  const handleSelect = (suggestion: AddressSuggestion) => {
    Keyboard.dismiss();
    seqRef.current++;
    setQuery(suggestion.street_address);
    setDirty(false);
    setResults([]);
    setStatus('idle');
    onSelect(suggestion);
  };

  const handleClear = () => {
    seqRef.current++;
    setQuery('');
    setDirty(false);
    setResults([]);
    setStatus('idle');
    onClear();
  };

  const visibleResults = results.slice(0, MAX_VISIBLE_RESULTS);
  const showResults = visibleResults.length > 0;

  return (
    <ThemedView style={[styles.wrapper, otherStyles]}>
      <ThemedText style={styles.label}>{title}</ThemedText>

      <ThemedView
        style={[
          styles.inputBox,
          { backgroundColor: themeColors.cardBackground, borderColor: themeColors.inputBorder },
          isFocused && { borderColor: themeColors.inputBorderFocused },
        ]}
      >
        <IconSymbol name="magnifyingglass" size={18} color={themeColors.placeholder} />
        <TextInput
          accessibilityRole="search"
          testID={testID}
          style={[
            styles.textInput,
            {
              color: themeColors.text,
              fontFamily: query ? Typography.families.semiBold : Typography.families.regular,
            },
          ]}
          value={query}
          placeholder={placeholder}
          placeholderTextColor={themeColors.placeholder}
          onChangeText={handleChangeText}
          onFocus={handleFocus}
          onBlur={handleBlur}
          editable={!!countryCode}
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={100}
          returnKeyType="search"
        />

        {status === 'searching' && (
          <ActivityIndicator size="small" color={themeColors.tint} style={styles.trailingIcon} />
        )}
        {status !== 'searching' && query.length > 0 && (
          <TouchableOpacity
            onPress={handleClear}
            style={styles.trailingIcon}
            accessibilityLabel={clearAccessibilityLabel}
            accessibilityHint={t('a11y.hints.clearField')}
            accessibilityRole="button"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <IconSymbol name="xmark" size={18} color={themeColors.secondaryText} />
          </TouchableOpacity>
        )}
      </ThemedView>

      {showResults && (
        <ThemedView
          style={[
            styles.resultsList,
            { backgroundColor: themeColors.cardBackground, borderColor: themeColors.inputBorder },
          ]}
        >
          <ScrollView
            style={styles.resultsScroll}
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
          >
            {visibleResults.map((suggestion, index) => (
              <TouchableOpacity
                key={`${suggestion.label}-${index}`}
                testID={`address-suggestion-${index}`}
                style={[
                  styles.resultRow,
                  index < visibleResults.length - 1 && {
                    borderBottomColor: themeColors.separator,
                    borderBottomWidth: StyleSheet.hairlineWidth,
                  },
                ]}
                onPress={() => handleSelect(suggestion)}
                accessibilityRole="button"
                accessibilityLabel={suggestion.label}
                accessibilityHint={t('a11y.hints.useAddress')}
              >
                <IconSymbol name="location.fill" size={16} color={themeColors.tint} />
                <ThemedText style={styles.resultText} numberOfLines={2}>
                  {suggestion.label}
                </ThemedText>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </ThemedView>
      )}

      {status === 'searching' && (
        <ThemedText style={[styles.statusText, { color: themeColors.secondaryText }]}>
          {searchingText}
        </ThemedText>
      )}
      {status === 'no_results' && (
        <ThemedText style={[styles.statusText, { color: themeColors.secondaryText }]}>
          {noResultsText}
        </ThemedText>
      )}
      {status === 'unavailable' && (
        <ThemedText style={[styles.statusText, { color: themeColors.secondaryText }]}>
          {unavailableText}
        </ThemedText>
      )}
      {status === 'error' && (
        <ThemedText style={[styles.statusText, { color: themeColors.error }]}>
          {errorText}
        </ThemedText>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: Spacing.sm,
  },
  label: {
    fontSize: Typography.sizes.sm,
    fontFamily: Typography.families.semiBold,
    marginBottom: Spacing.sm,
  },
  inputBox: {
    width: '100%',
    height: 56,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  textInput: {
    flex: 1,
    fontSize: Typography.sizes.sm,
  },
  trailingIcon: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  resultsList: {
    marginTop: Spacing.sm,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  resultsScroll: {
    maxHeight: DROPDOWN_HEADROOM,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  resultText: {
    flex: 1,
    fontSize: Typography.sizes.sm,
    fontFamily: Typography.families.regular,
  },
  statusText: {
    fontSize: Typography.sizes.xs,
    fontFamily: Typography.families.regular,
    marginTop: Spacing.sm,
    marginLeft: Spacing.xs,
  },
});
