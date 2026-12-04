import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { logger } from '@/utils/logger';
import GlobalProvider, { useGlobalContext } from '@/context/GlobalProvider';
import { SavedEventsProvider } from '@/context/SavedEventsProvider';
import { LikedEventsProvider } from '@/context/LikedEventsProvider';
import { FollowedOrgsProvider } from '@/context/FollowedOrgsProvider';
import { PostalCodeProvider } from '@/context/PostalCodeProvider';
import { HomeAreaProvider } from '@/context/HomeAreaProvider';
import { PastEventsProvider } from '@/context/PastEventsProvider';
import { TemplatesProvider } from '@/context/TemplatesProvider';
import { OrganizationsProvider } from '@/context/OrganizationsProvider';
import { UserOrganizationsProvider } from '@/context/UserOrganizationsProvider';
import { ExploreTabProvider } from '@/context/ExploreTabProvider';
import { VersionCheckProvider } from '@/context/VersionCheckProvider';
import { VersionGate } from '@/components/version';
import { DeviceIntegrityGate } from '@/components/integrity';
import { DeviceIntegrityProvider } from '@/context/DeviceIntegrityProvider';
import { ConnectionGate, OfflineBanner } from '@/components/connection';
import { ConnectivityProvider } from '@/context/ConnectivityProvider';
import { NotificationsBootstrap } from '@/components/NotificationsBootstrap';
import { EventsPrefetch } from '@/components/EventsPrefetch';
import * as NavigationBar from 'expo-navigation-bar';
import * as Notifications from 'expo-notifications';
import { Platform, StyleSheet } from 'react-native';

import { useColorScheme } from '@/hooks/useColorScheme';

SplashScreen.preventAutoHideAsync().catch((error: unknown) => {
  logger.warn('[RootLayout] Could not keep the splash screen', {
    error: error instanceof Error ? error.message : String(error),
  });
});

// Foreground notifications: silent banner (iOS) + notification list, no sound/badge.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [fontsLoaded, error] = useFonts({
    'Poppins-Black': require('../assets/fonts/Poppins-Black.ttf'),
    'Poppins-Bold': require('../assets/fonts/Poppins-Bold.ttf'),
    'Poppins-ExtraBold': require('../assets/fonts/Poppins-ExtraBold.ttf'),
    'Poppins-ExtraLight': require('../assets/fonts/Poppins-ExtraLight.ttf'),
    'Poppins-Light': require('../assets/fonts/Poppins-Light.ttf'),
    'Poppins-Medium': require('../assets/fonts/Poppins-Medium.ttf'),
    'Poppins-Regular': require('../assets/fonts/Poppins-Regular.ttf'),
    'Poppins-SemiBold': require('../assets/fonts/Poppins-SemiBold.ttf'),
    'Poppins-Thin': require('../assets/fonts/Poppins-Thin.ttf'),
  });

  useEffect(() => {
    if (error) {
      logger.error('[RootLayout] Font loading failed', {
        error: error instanceof Error ? error.message : String(error),
      });
    }

    if (fontsLoaded || error) {
      SplashScreen.hideAsync().catch((error: unknown) => {
        logger.warn('[RootLayout] Could not hide the splash screen', {
          error: error instanceof Error ? error.message : String(error),
        });
      });
    }
  }, [fontsLoaded, error]);

  useEffect(() => {
    if (Platform.OS === 'android') {
      NavigationBar.setStyle(colorScheme === 'dark' ? 'light' : 'dark');
    }
  }, [colorScheme]);

  if (!fontsLoaded && !error) {
    return null;
  }

  return (
    // Required ancestor for react-native-gesture-handler gestures (e.g. the
    // drafts list's swipe-to-delete); renders as a plain View otherwise.
    <GestureHandlerRootView style={styles.gestureRoot}>
      <SafeAreaProvider>
        {/* Wraps BottomSheetModalProvider so the sheets and forms share one
            keyboard source of truth. */}
        <KeyboardProvider>
          {/* Provides the modal host for @gorhom/bottom-sheet filter sheets;
            pure UI context, so it wraps the data providers harmlessly. */}
          <BottomSheetModalProvider>
            {/* Starts the events fetch here, outside VersionGate: it renders a
                spinner instead of its children while /app/config is in flight, so
                GlobalProvider would otherwise not even mount — let alone fetch —
                until the version check is done. */}
            <EventsPrefetch />
            {/* VersionCheckProvider MUST be outermost - before GlobalProvider */}
            {/* This ensures version check happens BEFORE authentication */}
            <DeviceIntegrityProvider>
              <VersionCheckProvider>
                <VersionGate>
                  <DeviceIntegrityGate>
                    <GlobalProvider>
                      <ConnectionGate>
                        <ConnectivityProvider>
                          <UserOrganizationsProvider>
                            <SavedEventsProvider>
                              <LikedEventsProvider>
                                <FollowedOrgsProvider>
                                  <PastEventsProvider>
                                    <TemplatesProvider>
                                      <OrganizationsProvider>
                                        <PostalCodeProvider>
                                          <HomeAreaProvider>
                                            <ThemeProvider
                                              value={
                                                colorScheme === 'dark' ? DarkTheme : DefaultTheme
                                              }
                                            >
                                              <ExploreTabProvider>
                                                <NotificationsBootstrap />
                                                <RootNavigator />
                                                <OfflineBanner />
                                                <StatusBar
                                                  style={colorScheme === 'dark' ? 'light' : 'dark'}
                                                />
                                              </ExploreTabProvider>
                                            </ThemeProvider>
                                          </HomeAreaProvider>
                                        </PostalCodeProvider>
                                      </OrganizationsProvider>
                                    </TemplatesProvider>
                                  </PastEventsProvider>
                                </FollowedOrgsProvider>
                              </LikedEventsProvider>
                            </SavedEventsProvider>
                          </UserOrganizationsProvider>
                        </ConnectivityProvider>
                      </ConnectionGate>
                    </GlobalProvider>
                  </DeviceIntegrityGate>
                </VersionGate>
              </VersionCheckProvider>
            </DeviceIntegrityProvider>
          </BottomSheetModalProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  gestureRoot: {
    flex: 1,
  },
});

function RootNavigator() {
  const { isLogged } = useGlobalContext();

  // SDK 58 makes iOS 26+ native headers transparent with content scrolling under
  // them; keep them opaque so screens lay out below the header as before.
  return (
    <Stack screenOptions={{ headerTransparent: false }}>
      {/* Auth screens: only accessible when NOT logged in */}
      <Stack.Protected guard={!isLogged}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      </Stack.Protected>

      {/* Edit screens: only accessible when logged in. gestureEnabled is off so
          the iOS swipe-back can't bypass the unsaved-changes guard (which only
          intercepts the buttons and the Android back). */}
      <Stack.Protected guard={isLogged}>
        <Stack.Screen
          name="event-edit/[id]"
          options={{ headerShown: false, gestureEnabled: false }}
        />
        {/* gestureEnabled: false so a swipe-back cannot bypass the
            unsaved-changes guard (mirrors event-edit above). */}
        <Stack.Screen
          name="draft-edit/[id]"
          options={{ headerShown: false, gestureEnabled: false }}
        />
        {/* Triage deck: presented modally and outside the tabs, so the tab bar
            is hidden and the deck owns the whole screen. gestureEnabled: false
            because a swipe-back would fight the card's own pan gesture. */}
        <Stack.Screen
          name="draft-triage"
          options={{ headerShown: false, presentation: 'modal', gestureEnabled: false }}
        />
      </Stack.Protected>

      {/* Public routes: always accessible */}
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="event/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="series/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="organizer/[id]" options={{ headerShown: false }} />
      <Stack.Screen
        name="report-event"
        options={{
          headerShown: true,
          headerTitle: 'Report Event',
          headerBackVisible: true,
        }}
      />
      <Stack.Screen name="+not-found" />
    </Stack>
  );
}
