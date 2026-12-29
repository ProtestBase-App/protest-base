import { eventCategories } from '@/constants/EventCategories';
import { t } from '@/utils/i18n';
import { logger } from '@/utils/logger';

export interface CategoryColorSet {
  color: string;
  bg: string;
  border: string;
  badgeBg: string;
}

const CATEGORY_COLORS: Record<string, CategoryColorSet> = {
  Protest: {
    color: '#F94460',
    bg: 'rgba(249, 68, 96, 0.13)',
    border: 'rgba(249, 68, 96, 0.27)',
    badgeBg: 'rgba(249, 68, 96, 0.11)',
  },
  Strike: {
    color: '#FF9800',
    bg: 'rgba(255, 152, 0, 0.13)',
    border: 'rgba(255, 152, 0, 0.27)',
    badgeBg: 'rgba(255, 152, 0, 0.11)',
  },
  Learn: {
    color: '#2196F3',
    bg: 'rgba(33, 150, 243, 0.13)',
    border: 'rgba(33, 150, 243, 0.27)',
    badgeBg: 'rgba(33, 150, 243, 0.11)',
  },
  Support: {
    color: '#B35CC9',
    bg: 'rgba(179, 92, 201, 0.13)',
    border: 'rgba(179, 92, 201, 0.27)',
    badgeBg: 'rgba(179, 92, 201, 0.11)',
  },
  Act: {
    color: '#4CAF50',
    bg: 'rgba(76, 175, 80, 0.13)',
    border: 'rgba(76, 175, 80, 0.27)',
    badgeBg: 'rgba(76, 175, 80, 0.11)',
  },
};

const FALLBACK_CATEGORY_COLORS: CategoryColorSet = {
  color: '#8E8E93',
  bg: 'rgba(142, 142, 147, 0.13)',
  border: 'rgba(142, 142, 147, 0.27)',
  badgeBg: 'rgba(142, 142, 147, 0.11)',
};

export function getCategoryColors(category: string | undefined | null): CategoryColorSet {
  if (!category) return FALLBACK_CATEGORY_COLORS;
  return CATEGORY_COLORS[category] ?? FALLBACK_CATEGORY_COLORS;
}

const CANONICAL_CATEGORY_KEYS = new Set(eventCategories.map(({ value }) => value.toLowerCase()));

const loggedUnknownCategories = new Set<string>();

export function formatCategoryLabel(category: string): string {
  const key = category.toLowerCase();
  if (CANONICAL_CATEGORY_KEYS.has(key)) {
    return t(`categories.${key}`);
  }
  if (!loggedUnknownCategories.has(key)) {
    loggedUnknownCategories.add(key);
    logger.warn('[CategoryColors] Event has a category outside the canonical list', { category });
  }
  return category;
}

export function getDisplayCategory(
  categories: string[] | undefined | null,
  selectedCategories: string[]
): string | undefined {
  const primary = categories?.[0];
  if (!categories || selectedCategories.length === 0) return primary;
  if (primary && selectedCategories.includes(primary)) return primary;
  return categories.find((category) => selectedCategories.includes(category)) ?? primary;
}
