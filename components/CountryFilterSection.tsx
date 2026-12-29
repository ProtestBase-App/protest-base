import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { FiltersSheetSectionLabel } from '@/components/FiltersSheetShell';
import { FilterChip } from '@/components/ui/FilterChip';
import { Spacing } from '@/constants/DesignTokens';
import type { EventCountry } from '@/types/event.types';
import { getCountryFilterOptions } from '@/utils/countryOptions';
import { t } from '@/utils/i18n';

export interface CountryFilterSectionProps {
  selected: EventCountry | null;
  onSelect: (country: EventCountry | null) => void;
  userLanguage: string;
  franceEnabled?: boolean;
}

export function CountryFilterSection({
  selected,
  onSelect,
  userLanguage,
  franceEnabled = false,
}: CountryFilterSectionProps) {
  const options = useMemo(
    () => getCountryFilterOptions(userLanguage, { franceEnabled }),
    [userLanguage, franceEnabled]
  );

  return (
    <View style={styles.section}>
      <FiltersSheetSectionLabel label={t('filters.country')} />
      <View style={styles.chipRow}>
        <FilterChip
          testID="filter-country-all"
          label={t('filters.countryAll')}
          active={selected === null}
          onPress={() => onSelect(null)}
        />
        {options.map((option) => (
          <FilterChip
            key={option.value}
            testID={`filter-country-${option.value}`}
            label={option.label}
            active={selected === option.value}
            onPress={() => onSelect(option.value)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: 22,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
});

export default CountryFilterSection;
