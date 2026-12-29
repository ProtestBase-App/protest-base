import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';
import {
  BottomSheetBackdrop,
  BottomSheetBackdropProps,
  BottomSheetFooter,
  BottomSheetModal,
  BottomSheetScrollView,
  type BottomSheetFooterProps,
  type BottomSheetScrollViewMethods,
} from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/ThemedText';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { BorderRadius, Spacing, Typography } from '@/constants/DesignTokens';
import { useColorScheme } from '@/hooks/useColorScheme';
import { t } from '@/utils/i18n';
import {
  DROPDOWN_HEADROOM,
  DROPDOWN_LABEL_ROOM,
  getRevealScrollOffset,
} from '@/utils/keyboardReveal';
import { getThemeColors } from '@/utils/themeColors';

export interface FiltersSheetShellProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  testID?: string;
}

const REVEAL_SETTLE_MS = 120;

interface PinnedFooterState {
  footer: React.ReactNode;
  onClose: () => void;
  bottomInset: number;
}

interface PinnedFooterStore {
  get: () => PinnedFooterState;
  set: (next: PinnedFooterState) => void;
  subscribe: (listener: () => void) => () => void;
}

function createPinnedFooterStore(initial: PinnedFooterState): PinnedFooterStore {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set: (next) => {
      state = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

interface FiltersSheetKeyboardContextValue {
  revealFocusedInput: () => void;
}

const FiltersSheetKeyboardContext = createContext<FiltersSheetKeyboardContextValue>({
  revealFocusedInput: () => {},
});

export function useFiltersSheetKeyboard(): FiltersSheetKeyboardContextValue {
  return useContext(FiltersSheetKeyboardContext);
}

export function FiltersSheetShell({
  visible,
  onClose,
  title,
  children,
  footer,
  testID,
}: FiltersSheetShellProps) {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const hasFooter = footer !== undefined;
  const footerBottomInset = Math.max(insets.bottom, Spacing.lg);

  const [footerStore] = useState(() =>
    createPinnedFooterStore({ footer, onClose, bottomInset: footerBottomInset })
  );
  useLayoutEffect(() => {
    footerStore.set({ footer, onClose, bottomInset: footerBottomInset });
  }, [footerStore, footer, onClose, footerBottomInset]);

  const footerHeightRef = useRef(0);
  const renderFooter = useCallback(
    (props: BottomSheetFooterProps) => (
      <FiltersSheetPinnedFooter {...props} store={footerStore} heightRef={footerHeightRef} />
    ),
    [footerStore]
  );

  const sheetRef = useRef<BottomSheetModal>(null);
  const presentedRef = useRef(false);

  useEffect(() => {
    if (visible) {
      sheetRef.current?.present();
      presentedRef.current = true;
    } else if (presentedRef.current) {
      sheetRef.current?.dismiss();
      presentedRef.current = false;
    }
  }, [visible]);

  const handleDismiss = useCallback(() => {
    presentedRef.current = false;
    onClose();
  }, [onClose]);

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        pressBehavior="close"
        accessible={Platform.OS !== 'ios'}
        accessibilityRole={Platform.OS === 'ios' ? 'none' : undefined}
      />
    ),
    []
  );

  return (
    <BottomSheetModal
      ref={sheetRef}
      onDismiss={handleDismiss}
      accessible={false}
      enableDynamicSizing
      maxDynamicContentSize={windowHeight * 0.78}
      enablePanDownToClose
      backdropComponent={renderBackdrop}
      handleIndicatorStyle={{ backgroundColor: themeColors.separator }}
      backgroundStyle={{
        backgroundColor: themeColors.cardBackground,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
      }}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustPan"
      topInset={insets.top}
      footerComponent={hasFooter ? renderFooter : undefined}
    >
      <FiltersSheetBody
        title={title}
        onClose={onClose}
        hasFooter={hasFooter}
        footerHeightRef={footerHeightRef}
        testID={testID}
      >
        {children}
      </FiltersSheetBody>
    </BottomSheetModal>
  );
}

interface FiltersSheetPinnedFooterProps extends BottomSheetFooterProps {
  store: PinnedFooterStore;
  heightRef: React.RefObject<number>;
}

function FiltersSheetPinnedFooter({
  animatedFooterPosition,
  store,
  heightRef,
}: FiltersSheetPinnedFooterProps) {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);
  const { footer, onClose, bottomInset } = useSyncExternalStore(store.subscribe, store.get);

  const handleLayout = useCallback(
    (event: LayoutChangeEvent) => {
      heightRef.current = event.nativeEvent.layout.height;
    },
    [heightRef]
  );

  return (
    <BottomSheetFooter animatedFooterPosition={animatedFooterPosition}>
      <View
        testID="filters-sheet-footer"
        onLayout={handleLayout}
        onAccessibilityEscape={onClose}
        style={[
          styles.pinnedFooter,
          {
            backgroundColor: themeColors.cardBackground,
            borderTopColor: themeColors.separator,
            paddingBottom: bottomInset,
          },
        ]}
      >
        {footer}
      </View>
    </BottomSheetFooter>
  );
}

interface FiltersSheetBodyProps {
  title: string;
  onClose: () => void;
  hasFooter: boolean;
  footerHeightRef: React.RefObject<number>;
  children: React.ReactNode;
  testID?: string;
}

function FiltersSheetBody({
  title,
  onClose,
  hasFooter,
  footerHeightRef,
  children,
  testID,
}: FiltersSheetBodyProps) {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);

  const scrollRef = useRef<
    BottomSheetScrollViewMethods & Pick<ScrollViewInstance, 'getNativeScrollRef'>
  >(null);
  const contentRef = useRef<ViewInstance>(null);
  const viewportHeightRef = useRef(0);
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reveal = useCallback(() => {
    const input = TextInput.State.currentlyFocusedInput();
    const content = contentRef.current;
    const viewport = scrollRef.current?.getNativeScrollRef?.();
    const viewportHeight = viewportHeightRef.current - (hasFooter ? footerHeightRef.current : 0);
    if (!input || !content || !viewport || viewportHeight <= 0) return;

    input.measureLayout(
      content,
      (_x, y, _width, height) => {
        viewport.measureInWindow((_viewportX, viewportTop) => {
          input.measureInWindow((_inputX, inputTop) => {
            const current = y - (inputTop - viewportTop);
            const next = getRevealScrollOffset(
              current,
              viewportHeight,
              y - DROPDOWN_LABEL_ROOM,
              y + height + Spacing.md + DROPDOWN_HEADROOM
            );
            if (Math.abs(next - current) >= 1) {
              scrollRef.current?.scrollTo({ y: next, animated: true });
            }
          });
        });
      },
      () => {}
    );
  }, [hasFooter, footerHeightRef]);

  const scheduleReveal = useCallback(() => {
    if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    revealTimerRef.current = setTimeout(() => {
      revealTimerRef.current = null;
      reveal();
    }, REVEAL_SETTLE_MS);
  }, [reveal]);

  useEffect(() => {
    const subscription = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      scheduleReveal
    );
    return () => {
      subscription.remove();
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    };
  }, [scheduleReveal]);

  const handleLayout = useCallback(
    (event: LayoutChangeEvent) => {
      viewportHeightRef.current = event.nativeEvent.layout.height;
      scheduleReveal();
    },
    [scheduleReveal]
  );

  const keyboardContext = useMemo<FiltersSheetKeyboardContextValue>(
    () => ({ revealFocusedInput: reveal }),
    [reveal]
  );

  return (
    <FiltersSheetKeyboardContext.Provider value={keyboardContext}>
      <BottomSheetScrollView
        ref={scrollRef}
        testID={testID}
        onLayout={handleLayout}
        onContentSizeChange={scheduleReveal}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        enableFooterMarginAdjustment={hasFooter}
      >
        <View
          ref={contentRef}
          collapsable={false}
          onAccessibilityEscape={onClose}
          style={[styles.content, hasFooter && styles.contentAboveFooter]}
        >
          <View style={styles.headerRow}>
            <ThemedText style={styles.title}>{title}</ThemedText>
            <Pressable
              testID="filters-close"
              style={[styles.closeButton, { backgroundColor: themeColors.badgeBg }]}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              accessibilityHint={t('a11y.hints.closeDialog')}
            >
              <IconSymbol name="xmark" size={14} color={themeColors.secondaryText} />
            </Pressable>
          </View>

          {children}
        </View>
      </BottomSheetScrollView>
    </FiltersSheetKeyboardContext.Provider>
  );
}

export interface FiltersSheetSectionLabelProps {
  label: string;
}

export function FiltersSheetSectionLabel({ label }: FiltersSheetSectionLabelProps) {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);

  return (
    <ThemedText style={[styles.sectionLabel, { color: themeColors.secondaryText }]}>
      {label}
    </ThemedText>
  );
}

export interface FiltersSheetWarningBannerProps {
  message: string;
}

export function FiltersSheetWarningBanner({ message }: FiltersSheetWarningBannerProps) {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);

  return (
    <View style={[styles.warningBanner, { backgroundColor: themeColors.warningBg }]}>
      <IconSymbol name="exclamationmark.triangle" size={16} color={themeColors.warning} />
      <ThemedText style={[styles.warningText, { color: themeColors.warning }]}>
        {message}
      </ThemedText>
    </View>
  );
}

export interface FiltersSheetFooterProps {
  onReset: () => void;
  resetDisabled: boolean;
  onApply: () => void;
  applyDisabled: boolean;
  applyLabel: string;
}

export function FiltersSheetFooter({
  onReset,
  resetDisabled,
  onApply,
  applyDisabled,
  applyLabel,
}: FiltersSheetFooterProps) {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);

  return (
    <View style={styles.footer}>
      <Pressable
        testID="filters-reset"
        style={[
          styles.resetButton,
          {
            backgroundColor: themeColors.surfaceAltBackground,
            borderColor: themeColors.cardBorder,
          },
        ]}
        onPress={onReset}
        disabled={resetDisabled}
        accessibilityRole="button"
        accessibilityLabel={t('common.reset')}
        accessibilityHint={t('a11y.hints.resetFilters')}
        accessibilityState={{ disabled: resetDisabled }}
      >
        <ThemedText
          style={[
            styles.footerButtonLabel,
            { color: resetDisabled ? themeColors.placeholder : themeColors.text },
          ]}
        >
          {t('common.reset')}
        </ThemedText>
      </Pressable>

      <Pressable
        testID="filters-apply"
        style={[
          styles.applyButton,
          {
            backgroundColor: themeColors.cta,
            shadowColor: themeColors.cta,
            opacity: applyDisabled ? 0.5 : 1,
          },
        ]}
        onPress={onApply}
        disabled={applyDisabled}
        accessibilityRole="button"
        accessibilityState={{ disabled: applyDisabled }}
      >
        <ThemedText style={[styles.footerButtonLabel, styles.applyLabel]}>{applyLabel}</ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 20,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing['2xl'],
  },
  contentAboveFooter: {
    paddingBottom: Spacing.sm,
  },
  pinnedFooter: {
    paddingHorizontal: 20,
    paddingTop: Spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  flex: {
    flex: 1,
  },
  scrim: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    width: '100%',
    maxHeight: '78%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: Spacing.sm,
    paddingHorizontal: 20,
    paddingBottom: Spacing['2xl'],
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: Spacing.md,
  },
  scroll: {
    flexShrink: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.lg,
  },
  title: {
    fontSize: 19,
    fontFamily: Typography.families.extraBold,
    lineHeight: 26,
  },
  closeButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionLabel: {
    fontSize: Typography.sizes.xs,
    fontFamily: Typography.families.bold,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: Spacing.sm,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginTop: Spacing.sm,
  },
  warningText: {
    flex: 1,
    fontSize: Typography.sizes.xs,
    fontFamily: Typography.families.regular,
    lineHeight: 16,
  },
  footer: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  resetButton: {
    flex: 1,
    height: 48,
    borderRadius: 30,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyButton: {
    flex: 2,
    height: 48,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.35,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  footerButtonLabel: {
    fontSize: 15,
    fontFamily: Typography.families.semiBold,
  },
  applyLabel: {
    color: 'white',
  },
});

export default FiltersSheetShell;
