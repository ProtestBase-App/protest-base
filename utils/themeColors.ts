import { Colors } from '@/constants/Colors';

export const getThemeColors = (colorScheme: 'light' | 'dark') => {
  const isDark = colorScheme === 'dark';

  const scheme = colorScheme ?? 'light';
  const c = Colors[scheme];

  return {
    tint: c.tint,
    cta: c.cta,

    success: Colors.semantic.success,
    error: Colors.semantic.error,

    text: c.text,
    secondaryText: c.secondaryText,
    subtleText: isDark ? Colors.semantic.placeholderDark : Colors.semantic.placeholderLight,
    placeholder: c.placeholder,
    chevron: c.chevron,

    background: c.background,
    cardBackground: c.cardBackground,
    surfaceBackground: c.surfaceBackground,
    surfaceAltBackground: c.surfaceAltBackground,
    modalBackdrop: c.modalBackdrop,
    inputBackground: c.inputBackground,
    headerBackground: c.headerBackground,

    border: c.border,
    inputBorder: c.inputBorder,
    inputBorderFocused: c.inputBorderFocused,
    separator: c.separator,
    cardBorder: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.08)',

    badgeBg: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.04)',
    viewBadgeBg: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.04)',
    categoryBadgeBg: isDark ? 'rgba(249, 68, 96, 0.15)' : 'rgba(249, 68, 96, 0.1)',

    warning: '#F59E0B',
    warningBg: 'rgba(245, 158, 11, 0.15)',

    live: '#3DBE7B',
    liveBg: 'rgba(61, 190, 123, 0.14)',
    liveText: isDark ? '#3DBE7B' : '#2E9C63',
    liveBorder: 'rgba(61, 190, 123, 0.27)',

    icon: c.icon,

    link: c.link,
    destructive: c.destructive,
    errorText: c.errorText,
    errorBg: c.errorBg,

    buttonSecondaryBackground: c.buttonSecondaryBackground,
    buttonSecondaryBorder: c.buttonSecondaryBorder,

    highlightBackground: c.highlightBackground,
    highlightBorder: c.highlightBorder,
    highlightIconBackground: c.highlightIconBackground,

    shareButtonBg: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.05)',

    calendarAccent: c.calendarAccent,
    calendarDotDefault: c.calendarDotDefault,

    mapOverlay: isDark ? 'rgba(30, 30, 45, 0.9)' : 'rgba(255, 255, 255, 0.92)',
    mapOverlayStrong: isDark ? 'rgba(30, 30, 45, 0.94)' : 'rgba(255, 255, 255, 0.96)',
    mapOverlayBorder: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.1)',
    mapOverlayBorderActive: isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(0, 0, 0, 0.16)',
    mapChipText: isDark ? 'rgba(255, 255, 255, 0.75)' : 'rgba(0, 0, 0, 0.7)',
    mapAccentSoftText: isDark ? '#FF9CAB' : c.tint,
    mapHeaderGradientStart: isDark ? 'rgba(22, 22, 34, 0.95)' : 'rgba(250, 250, 250, 0.95)',
    mapHeaderGradientMid: isDark ? 'rgba(22, 22, 34, 0.72)' : 'rgba(250, 250, 250, 0.72)',
  };
};

export type ThemeColors = ReturnType<typeof getThemeColors>;
