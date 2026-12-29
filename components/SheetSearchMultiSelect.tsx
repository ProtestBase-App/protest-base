import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';

import { useFiltersSheetKeyboard } from '@/components/FiltersSheetShell';
import { ThemedText } from '@/components/ThemedText';
import { FilterChip } from '@/components/ui/FilterChip';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { Spacing, Typography } from '@/constants/DesignTokens';
import { useColorScheme } from '@/hooks/useColorScheme';
import { getThemeColors } from '@/utils/themeColors';
import { t } from '@/utils/i18n';

export interface SheetSearchMultiSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  searchText?: string;
}

export interface SheetSearchMultiSelectProps {
  options: SheetSearchMultiSelectOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
  resolveSelectedLabel: (value: string) => string;
  leadingIconName: 'mappin.and.ellipse' | 'person';
  minSearchLength?: number;
  maxVisibleOptions?: number;
  filterOptions?: (
    options: SheetSearchMultiSelectOption[],
    query: string
  ) => SheetSearchMultiSelectOption[];
  noResultsText?: string;
  minLengthHintText?: string;
  loading?: boolean;
  loadingText?: string;
  singleSelect?: boolean;
  maxSelected?: number;
  maxSelectedHint?: string;
  disabled?: boolean;
  inBottomSheet?: boolean;
  onFocusChange?: (focused: boolean) => void;
  testID?: string;
}

export function SheetSearchMultiSelect({
  options,
  selected,
  onChange,
  placeholder,
  resolveSelectedLabel,
  leadingIconName,
  minSearchLength = 0,
  maxVisibleOptions = 5,
  filterOptions,
  noResultsText,
  minLengthHintText,
  loading = false,
  loadingText,
  singleSelect = false,
  maxSelected,
  maxSelectedHint,
  disabled = false,
  inBottomSheet = false,
  onFocusChange,
  testID,
}: SheetSearchMultiSelectProps) {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);

  const SearchInput = (inBottomSheet ? BottomSheetTextInput : TextInput) as typeof TextInput;
  const { revealFocusedInput } = useFiltersSheetKeyboard();

  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<TextInputInstance>(null);
  const blurTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current);
    };
  }, []);

  const handleFocus = () => {
    if (blurTimeoutRef.current) {
      clearTimeout(blurTimeoutRef.current);
      blurTimeoutRef.current = null;
    }
    setFocused(true);
    onFocusChange?.(true);
    revealFocusedInput();
  };

  const handleBlur = () => {
    blurTimeoutRef.current = setTimeout(() => {
      setFocused(false);
      onFocusChange?.(false);
    }, 120);
  };

  const normalizedQuery = query.trim().toLowerCase();

  const atMax = !singleSelect && maxSelected != null && selected.length >= maxSelected;

  const visibleOptions = useMemo(() => {
    if (disabled || !focused || atMax) return [];
    if (normalizedQuery.length < minSearchLength) return [];
    const unselected = options.filter((option) => !selected.includes(option.value));
    const matched =
      normalizedQuery.length === 0
        ? unselected
        : filterOptions
          ? filterOptions(unselected, normalizedQuery)
          : unselected.filter((option) =>
              (option.searchText ?? option.label.toLowerCase()).includes(normalizedQuery)
            );
    return matched.slice(0, maxVisibleOptions);
  }, [
    disabled,
    focused,
    atMax,
    normalizedQuery,
    options,
    selected,
    minSearchLength,
    maxVisibleOptions,
    filterOptions,
  ]);

  const panelActive = focused && !disabled && !atMax;
  const belowMinLength = normalizedQuery.length < minSearchLength;
  const showLoading = panelActive && loading && visibleOptions.length === 0 && !!loadingText;
  const showMinLengthHint = panelActive && !showLoading && belowMinLength && !!minLengthHintText;
  const showNoResults =
    panelActive &&
    !showLoading &&
    !belowMinLength &&
    normalizedQuery.length > 0 &&
    visibleOptions.length === 0 &&
    !!noResultsText;
  const dropdownOpen =
    visibleOptions.length > 0 || showLoading || showMinLengthHint || showNoResults;

  const handleRemove = (value: string) => {
    onChange(selected.filter((v) => v !== value));
  };

  const handleSelect = (value: string) => {
    if (atMax) return;
    onChange(singleSelect ? [value] : [...selected, value]);
    setQuery('');
    if (singleSelect) {
      inputRef.current?.blur();
    } else {
      inputRef.current?.focus();
    }
  };

  const handleClearQuery = () => {
    setQuery('');
    inputRef.current?.focus();
  };

  return (
    <View testID={testID}>
      {selected.length > 0 && (
        <View style={styles.selectedRow}>
          {selected.map((value) => {
            const label = resolveSelectedLabel(value);
            return (
              <FilterChip
                key={value}
                label={label}
                small
                active
                removable={!disabled}
                disabled={disabled}
                leading={<IconSymbol name={leadingIconName} size={11} color={themeColors.tint} />}
                onPress={() => handleRemove(value)}
                accessibilityLabel={`Remove ${label}`}
                accessibilityHint={t('a11y.hints.removeSelection')}
              />
            );
          })}
        </View>
      )}

      <View
        style={[
          styles.inputRow,
          {
            backgroundColor: themeColors.surfaceAltBackground,
            borderColor: focused ? themeColors.inputBorderFocused : themeColors.cardBorder,
          },
          dropdownOpen && styles.inputRowOpen,
          disabled && styles.inputRowDisabled,
        ]}
      >
        <IconSymbol name="magnifyingglass" size={15} color={themeColors.placeholder} />
        <SearchInput
          ref={inputRef}
          style={[styles.input, { color: themeColors.text }]}
          value={query}
          onChangeText={setQuery}
          onFocus={handleFocus}
          onBlur={handleBlur}
          placeholder={placeholder}
          placeholderTextColor={themeColors.placeholder}
          autoCorrect={false}
          editable={!disabled}
          underlineColorAndroid="transparent"
          accessibilityLabel={placeholder}
          accessibilityHint={t('a11y.hints.searchAsYouType')}
          accessibilityState={{ disabled }}
          testID={testID ? `${testID}-input` : undefined}
        />
        {!disabled &&
          (query.length > 0 ? (
            <Pressable
              onPress={handleClearQuery}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              accessibilityHint={t('a11y.hints.clearField')}
              hitSlop={8}
            >
              <IconSymbol name="xmark" size={12} color={themeColors.placeholder} />
            </Pressable>
          ) : (
            <IconSymbol name="chevron.down" size={16} color={themeColors.placeholder} />
          ))}
      </View>

      {dropdownOpen && (
        <View
          style={[
            styles.dropdown,
            {
              backgroundColor: themeColors.surfaceAltBackground,
              borderColor: themeColors.cardBorder,
            },
          ]}
        >
          {visibleOptions.length > 0 ? (
            visibleOptions.map((option, index) => (
              <Pressable
                key={option.value}
                testID={testID ? `${testID}-option-${index}` : undefined}
                style={[
                  styles.optionRow,
                  index > 0 && { borderTopWidth: 0.5, borderTopColor: themeColors.separator },
                ]}
                onPress={() => handleSelect(option.value)}
                accessibilityRole="button"
                accessibilityLabel={option.label}
                accessibilityHint={t('a11y.hints.selectOption')}
              >
                <IconSymbol name={leadingIconName} size={12} color={themeColors.secondaryText} />
                <View style={styles.optionText}>
                  <ThemedText style={styles.optionLabel} numberOfLines={1}>
                    {option.label}
                  </ThemedText>
                  {option.sublabel ? (
                    <ThemedText
                      style={[styles.optionSublabel, { color: themeColors.secondaryText }]}
                    >
                      {option.sublabel}
                    </ThemedText>
                  ) : null}
                </View>
                <ThemedText style={[styles.optionAdd, { color: themeColors.placeholder }]}>
                  +
                </ThemedText>
              </Pressable>
            ))
          ) : (
            <View style={styles.messageRow}>
              {showLoading && (
                <ActivityIndicator
                  size="small"
                  color={themeColors.tint}
                  style={styles.messageSpinner}
                />
              )}
              <ThemedText style={[styles.messageText, { color: themeColors.secondaryText }]}>
                {showLoading ? loadingText : showMinLengthHint ? minLengthHintText : noResultsText}
              </ThemedText>
            </View>
          )}
        </View>
      )}

      {atMax && maxSelectedHint ? (
        <ThemedText style={[styles.maxHint, { color: themeColors.secondaryText }]}>
          {maxSelectedHint}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  selectedRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: Spacing.sm,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 1,
    borderRadius: 13,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  inputRowOpen: {
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  inputRowDisabled: {
    opacity: 0.55,
  },
  input: {
    flex: 1,
    fontSize: Typography.sizes.sm,
    fontFamily: Typography.families.regular,
    paddingVertical: 0,
  },
  dropdown: {
    borderWidth: 1,
    borderTopWidth: 0,
    borderBottomLeftRadius: 13,
    borderBottomRightRadius: 13,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  optionText: {
    flex: 1,
  },
  optionLabel: {
    fontSize: Typography.sizes.sm,
    fontFamily: Typography.families.medium,
    lineHeight: 18,
  },
  optionSublabel: {
    fontSize: Typography.sizes.xs,
    fontFamily: Typography.families.regular,
    lineHeight: 16,
  },
  optionAdd: {
    fontSize: Typography.sizes.base,
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  messageSpinner: {
    marginRight: Spacing.sm,
  },
  messageText: {
    fontSize: Typography.sizes.sm,
    fontFamily: Typography.families.regular,
  },
  maxHint: {
    fontSize: Typography.sizes.xs,
    fontFamily: Typography.families.regular,
    marginTop: 6,
  },
});

export default SheetSearchMultiSelect;
