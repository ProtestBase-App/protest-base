import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  Keyboard,
  Platform,
  StyleSheet,
  TextInput,
  View,
  type LayoutChangeEvent,
  type ScrollViewProps,
  type StyleProp,
  type ViewInstance,
  type ViewStyle,
} from 'react-native';
import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';
import {
  KeyboardAwareScrollView,
  useReanimatedKeyboardAnimation,
  type KeyboardAwareScrollViewRef,
} from 'react-native-keyboard-controller';

import { ThemedView } from '@/components/ThemedView';
import { Spacing } from '@/constants/DesignTokens';
import { getDropdownHeadroom, getFooterLift } from '@/utils/keyboardReveal';

const DEFAULT_EDGES: Edge[] = ['top', 'left', 'right'];
const FIELD_JUMP_HEADROOM = Spacing.xl;

interface FormKeyboardContextValue {
  setDropdownFocused: (focused: boolean) => void;
}

const FormKeyboardContext = createContext<FormKeyboardContextValue>({
  setDropdownFocused: () => {},
});

export function useFormKeyboard(): FormKeyboardContextValue {
  return useContext(FormKeyboardContext);
}

interface FormFieldJumpContextValue {
  registerField: (field: string, view: ViewInstance | null) => void;
  scrollToField: (field: string) => void;
}

const FormFieldJumpContext = createContext<FormFieldJumpContextValue>({
  registerField: () => {},
  scrollToField: () => {},
});

export function useFormFieldJump(): FormFieldJumpContextValue {
  return useContext(FormFieldJumpContext);
}

export interface FormFieldAnchorProps {
  field: string | readonly string[];
  children: ReactNode;
}

export function FormFieldAnchor({ field, children }: FormFieldAnchorProps) {
  const { registerField } = useFormFieldJump();
  const anchorRef = useCallback(
    (view: ViewInstance | null) => {
      for (const name of typeof field === 'string' ? [field] : field) {
        registerField(name, view);
      }
    },
    [field, registerField]
  );

  return (
    <View ref={anchorRef} collapsable={false}>
      {children}
    </View>
  );
}

export interface FormScreenScaffoldProps {
  children: ReactNode;
  footer?: ReactNode;
  scrollViewRef?: RefObject<KeyboardAwareScrollViewRef | null>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  edges?: Edge[];
  onScroll?: ScrollViewProps['onScroll'];
  inSheet?: boolean;
}

export function useTabBarBelowForm(inSheet: boolean): number {
  const tabBarHeight = useContext(BottomTabBarHeightContext) ?? 0;
  return inSheet && Platform.OS === 'ios' ? 0 : tabBarHeight;
}

function KeyboardFooter({ gapBelow, children }: { gapBelow: number; children: ReactNode }) {
  const { height } = useReanimatedKeyboardAnimation();
  const liftStyle = useAnimatedStyle(
    () => ({ transform: [{ translateY: getFooterLift(height.value, gapBelow) }] }),
    [gapBelow]
  );

  return (
    <Animated.View style={[styles.footerWrapper, liftStyle]} testID="form-footer">
      {children}
    </Animated.View>
  );
}

export function FormScreenScaffold({
  children,
  footer,
  scrollViewRef,
  contentContainerStyle,
  edges = DEFAULT_EDGES,
  onScroll,
  inSheet = false,
}: FormScreenScaffoldProps) {
  const internalRef = useRef<KeyboardAwareScrollViewRef>(null);
  const scrollRef = scrollViewRef ?? internalRef;
  const { bottom: bottomInset } = useSafeAreaInsets();
  const iosSheetInset = inSheet && Platform.OS === 'ios' ? bottomInset : 0;
  const tabBarBelow = useTabBarBelowForm(inSheet);
  const aboveTabBar = tabBarBelow > 0;
  const floatingTabBar = footer && Platform.OS === 'ios' ? tabBarBelow : 0;
  const viewportRef = useRef<ViewInstance>(null);
  const contentRef = useRef<ViewInstance>(null);
  const fieldsRef = useRef(new Map<string, ViewInstance>());
  const viewportHeightRef = useRef(0);
  const footerHeightRef = useRef(0);

  const [footerHeight, setFooterHeight] = useState(0);
  const [dropdownFocused, setDropdownFocused] = useState(false);
  const [dropdownHeadroom, setDropdownHeadroom] = useState(0);

  const bottomOffset = footerHeight + dropdownHeadroom + Spacing.md;

  useEffect(() => {
    if (!dropdownFocused) return;

    let active = true;
    const fitHeadroom = () => {
      const keyboard = Keyboard.metrics();
      const input = TextInput.State.currentlyFocusedInput();
      const viewport = viewportRef.current;
      if (!keyboard || !input || !viewport) return;

      viewport.measureInWindow((_x, viewportTop) => {
        input.measureInWindow((_inputX, _inputY, _width, inputHeight) => {
          if (!active) return;
          setDropdownHeadroom(
            getDropdownHeadroom({
              keyboardTop: keyboard.screenY,
              viewportTop,
              bottomInset: footerHeight + Spacing.md,
              inputHeight,
            })
          );
        });
      });
    };

    if (Keyboard.isVisible()) fitHeadroom();
    const subscription = Keyboard.addListener('keyboardDidShow', fitHeadroom);
    return () => {
      active = false;
      subscription.remove();
    };
  }, [dropdownFocused, footerHeight]);

  useEffect(() => {
    if (dropdownHeadroom > 0) {
      scrollRef.current?.assureFocusedInputVisible?.();
    }
  }, [dropdownHeadroom, scrollRef]);

  const handleFooterLayout = useCallback((event: LayoutChangeEvent) => {
    footerHeightRef.current = event.nativeEvent.layout.height;
    setFooterHeight(event.nativeEvent.layout.height);
  }, []);

  const handleViewportLayout = useCallback((event: LayoutChangeEvent) => {
    viewportHeightRef.current = event.nativeEvent.layout.height;
  }, []);

  const handleDropdownFocused = useCallback((focused: boolean) => {
    setDropdownFocused(focused);
    if (!focused) setDropdownHeadroom(0);
  }, []);

  const keyboardContext = useMemo<FormKeyboardContextValue>(
    () => ({ setDropdownFocused: handleDropdownFocused }),
    [handleDropdownFocused]
  );

  const registerField = useCallback((field: string, view: ViewInstance | null) => {
    if (view) {
      fieldsRef.current.set(field, view);
    } else {
      fieldsRef.current.delete(field);
    }
  }, []);

  const scrollToField = useCallback(
    (field: string) => {
      const jump = () => {
        const target = fieldsRef.current.get(field);
        const content = contentRef.current;
        if (!target || !content) return;

        target.measureLayout(
          content,
          (_x, y, _width, height) => {
            const visibleHeight = viewportHeightRef.current - footerHeightRef.current;
            const fitsFromTop = y + height + Spacing.md <= visibleHeight;
            scrollRef.current?.scrollTo({
              y: fitsFromTop ? 0 : Math.max(0, y - FIELD_JUMP_HEADROOM),
              animated: true,
            });
          },
          () => {}
        );
      };

      if (!Keyboard.isVisible()) {
        jump();
        return;
      }

      const subscription = Keyboard.addListener('keyboardDidHide', () => {
        subscription.remove();
        jump();
      });
      Keyboard.dismiss();
    },
    [scrollRef]
  );

  const fieldJumpContext = useMemo<FormFieldJumpContextValue>(
    () => ({ registerField, scrollToField }),
    [registerField, scrollToField]
  );

  return (
    <FormKeyboardContext.Provider value={keyboardContext}>
      <ThemedView style={[styles.wrapper, { paddingBottom: floatingTabBar }]} testID="form-screen">
        <SafeAreaView style={styles.safeArea} edges={edges}>
          <View
            ref={viewportRef}
            collapsable={false}
            style={styles.viewport}
            onLayout={handleViewportLayout}
          >
            <KeyboardAwareScrollView
              ref={scrollRef}
              bottomOffset={bottomOffset}
              contentContainerStyle={[
                contentContainerStyle,
                { paddingBottom: footerHeight + Spacing.xl },
              ]}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              onScroll={onScroll}
            >
              <View ref={contentRef} collapsable={false} style={styles.content}>
                <FormFieldJumpContext.Provider value={fieldJumpContext}>
                  {children}
                </FormFieldJumpContext.Provider>
              </View>
            </KeyboardAwareScrollView>
          </View>

          {footer ? (
            <KeyboardFooter gapBelow={aboveTabBar ? tabBarBelow : iosSheetInset}>
              <ThemedView onLayout={handleFooterLayout}>
                <SafeAreaView
                  edges={aboveTabBar ? [] : ['bottom']}
                  style={{ marginBottom: iosSheetInset }}
                >
                  {footer}
                </SafeAreaView>
              </ThemedView>
            </KeyboardFooter>
          ) : null}
        </SafeAreaView>
      </ThemedView>
    </FormKeyboardContext.Provider>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  viewport: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
  },
  footerWrapper: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
});

export default FormScreenScaffold;
