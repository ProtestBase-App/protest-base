import React, { useEffect } from 'react';
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type TextInstance,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';

import FormField from '@/components/FormField';
import { ThemedText } from '@/components/ThemedText';
import { BorderRadius, Spacing, Typography } from '@/constants/DesignTokens';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useFocusOnChange } from '@/hooks/useOverlayFocus';
import { t } from '@/utils/i18n';
import { extractPostLink } from '@/utils/instagramImport';
import { logger } from '@/utils/logger';
import { getThemeColors } from '@/utils/themeColors';

const PASTE_BUTTON_HEIGHT = 44;

export interface ImportLinkStepProps {
  link: string;
  onChangeLink: (link: string) => void;
  onPasteRefused: () => void;
  onSubmit: () => void;
  errorText?: string;
  focusOnShow?: boolean;
}

export function ImportLinkStep({
  link,
  onChangeLink,
  onPasteRefused,
  onSubmit,
  errorText,
  focusOnShow = false,
}: ImportLinkStepProps) {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);
  const introRef = React.useRef<TextInstance>(null);
  useFocusOnChange(focusOnShow ? 'shown' : null, introRef);

  useEffect(() => {
    if (errorText) AccessibilityInfo.announceForAccessibility(errorText);
  }, [errorText]);

  const applyPasted = (pasted: unknown) => {
    if (typeof pasted !== 'string' || !pasted.trim()) return;
    const found = extractPostLink(pasted);
    if (found) onChangeLink(found);
    else onPasteRefused();
  };

  const pasteFromClipboard = async () => {
    try {
      applyPasted(await Clipboard.getStringAsync());
    } catch (error) {
      logger.warn('[InstagramImport] Could not read the clipboard', {
        error: error instanceof Error ? error.name : 'unknown',
      });
    }
  };

  const usesSystemPasteButton = Platform.OS === 'ios' && Clipboard.isPasteButtonAvailable;

  return (
    <View style={styles.step} testID="import-step-link">
      <ThemedText ref={introRef} style={styles.intro}>
        {t('instagramImport.intro')}
      </ThemedText>

      <View>
        <FormField
          testID="input-import-link"
          title={t('instagramImport.linkLabel')}
          value={link}
          placeholder={t('instagramImport.linkPlaceholder')}
          handleChangeText={onChangeLink}
          errorText={errorText}
          keyboardType="url"
          inputMode="url"
          textContentType="URL"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          returnKeyType="go"
          onSubmitEditing={onSubmit}
        />
        <View style={styles.pasteRow}>
          {usesSystemPasteButton ? (
            <Clipboard.ClipboardPasteButton
              testID="btn-import-paste"
              style={styles.systemPaste}
              acceptedContentTypes={['plain-text', 'url']}
              displayMode="iconAndLabel"
              cornerStyle="capsule"
              backgroundColor={themeColors.cta}
              foregroundColor="white"
              onPress={(pasted) => {
                if (pasted.type === 'text') applyPasted(pasted.text);
              }}
            />
          ) : (
            <Pressable
              testID="btn-import-paste"
              onPress={pasteFromClipboard}
              style={({ pressed }) => [
                styles.paste,
                {
                  backgroundColor: themeColors.buttonSecondaryBackground,
                  borderColor: themeColors.buttonSecondaryBorder,
                },
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={t('instagramImport.paste')}
              accessibilityHint={t('a11y.hints.pasteLink')}
            >
              <ThemedText style={styles.pasteText}>{t('instagramImport.paste')}</ThemedText>
            </Pressable>
          )}
        </View>
      </View>

      <ThemedText style={[styles.helper, { color: themeColors.secondaryText }]}>
        {t('instagramImport.postsOnly')}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  step: {
    gap: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
  },
  intro: {
    fontSize: 15,
    fontFamily: Typography.families.regular,
    lineHeight: 22,
  },
  pasteRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: Spacing.xs,
  },
  systemPaste: {
    height: PASTE_BUTTON_HEIGHT,
    width: 120,
  },
  paste: {
    justifyContent: 'center',
    minHeight: PASTE_BUTTON_HEIGHT,
    paddingHorizontal: Spacing.lg,
    borderWidth: 1,
    borderRadius: BorderRadius.full,
  },
  pasteText: {
    fontSize: Typography.sizes.sm,
    fontFamily: Typography.families.semiBold,
  },
  pressed: {
    opacity: 0.7,
  },
  helper: {
    fontSize: 13,
    fontFamily: Typography.families.regular,
    lineHeight: 18,
  },
});
