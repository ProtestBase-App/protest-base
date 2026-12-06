import { ExpoConfig } from 'expo/config';
import {
  withAndroidManifest,
  withGradleProperties,
  AndroidConfig,
  type ConfigPlugin,
} from 'expo/config-plugins';
import { version } from './package.json';

const withDisabledAndroidBackup: ConfigPlugin = (config) =>
  withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    app.$['android:allowBackup'] = 'false';
    return cfg;
  });

const PORTRAIT_FEATURE = 'android.hardware.screen.portrait';
const withOptionalPortraitFeature: ConfigPlugin = (config) =>
  withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    const features = (manifest['uses-feature'] ??= []);
    const existing = features.find((f) => f.$['android:name'] === PORTRAIT_FEATURE);
    if (existing) {
      existing.$['android:required'] = 'false';
    } else {
      features.push({ $: { 'android:name': PORTRAIT_FEATURE, 'android:required': 'false' } });
    }
    return cfg;
  });

const GRADLE_JVM_ARGS = '-Xmx4096m -XX:MaxMetaspaceSize=2048m';
const withGradleHeap: ConfigPlugin = (config) =>
  withGradleProperties(config, (cfg) => {
    const existing = cfg.modResults.find(
      (item) => item.type === 'property' && item.key === 'org.gradle.jvmargs'
    );
    if (existing && existing.type === 'property') {
      existing.value = GRADLE_JVM_ARGS;
    } else {
      cfg.modResults.push({
        type: 'property',
        key: 'org.gradle.jvmargs',
        value: GRADLE_JVM_ARGS,
      });
    }
    return cfg;
  });

const EAS_PROJECT_ID =
  process.env.EXPO_PUBLIC_EAS_PROJECT_ID || '69a8218a-b465-44e8-bcc5-b7f7d61d427d';
const PROJECT_SLUG = process.env.EXPO_PUBLIC_PROJECT_SLUG || 'protest-base';
const OWNER = process.env.EXPO_PUBLIC_EAS_OWNER || 'protestbase';

const APP_NAME = 'ProtestBase';
const BUNDLE_IDENTIFIER = 'be.protestbase.app';
const PACKAGE_NAME = 'be.protestbase.app';
const ICON = './assets/images/icons/iOS.png';
const ADAPTIVE_ICON = './assets/images/icons/Android.png';
const SCHEME = 'protest-base';

export default (): ExpoConfig => {
  console.log('⚙️ Building app for environment:', process.env.APP_ENV);
  const appEnv = (process.env.APP_ENV as 'development' | 'preview' | 'production') || 'development';
  const { name, bundleIdentifier, icon, adaptiveIcon, packageName, scheme } =
    getDynamicAppConfig(appEnv);
  const passkeyDevDomain = process.env.PASSKEY_DEV_DOMAIN?.trim();

  const config: ExpoConfig = {
    name: name,
    version: version,
    slug: PROJECT_SLUG,
    orientation: 'portrait',
    userInterfaceStyle: 'automatic',
    icon: icon,
    scheme: scheme,
    ios: {
      supportsTablet: true,
      bundleIdentifier: bundleIdentifier,
      ...(appEnv === 'production'
        ? { associatedDomains: ['applinks:protestbase.be', 'webcredentials:protestbase.be'] }
        : passkeyDevDomain
          ? { associatedDomains: [`webcredentials:${passkeyDevDomain}?mode=developer`] }
          : {}),
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        ...(appEnv === 'production'
          ? {}
          : {
              NSAppTransportSecurity: {
                NSAllowsArbitraryLoads: true,
              },
            }),
      },
    },
    android: {
      adaptiveIcon: {
        foregroundImage: adaptiveIcon,
        backgroundColor: '#ffffff',
      },
      package: packageName,
      blockedPermissions: [
        'android.permission.ACCESS_FINE_LOCATION',
        'android.permission.ACCESS_COARSE_LOCATION',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        'android.permission.SYSTEM_ALERT_WINDOW',
        'android.permission.READ_MEDIA_IMAGES',
        'android.permission.READ_MEDIA_VIDEO',
        'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.READ_CALENDAR',
        'android.permission.WRITE_CALENDAR',
      ],
      intentFilters: [
        {
          action: 'VIEW',
          autoVerify: appEnv === 'production',
          data: [
            {
              scheme: 'https',
              host: 'protestbase.be',
              pathPrefix: '/event',
            },
          ],
          category: ['BROWSABLE', 'DEFAULT'],
        },
      ],
    },
    extra: {
      router: {
        origin: false,
      },
      eas: {
        projectId: EAS_PROJECT_ID,
      },
      appEnv,
      apiKey: process.env.EXPO_PUBLIC_API_KEY,
    },
    plugins: [
      'expo-router',
      [
        'expo-secure-store',
        {
          faceIDPermission: false,
        },
      ],
      [
        'expo-splash-screen',
        {
          image: './assets/images/splash.png',
          imageWidth: 200,
          resizeMode: 'contain',
          backgroundColor: '#ffffff',
        },
      ],
      'expo-font',
      [
        'expo-image-picker',
        {
          photosPermission: 'The app accesses your photos to add a picture when creating an event.',
          cameraPermission: false,
          microphonePermission: false,
        },
      ],
      [
        'expo-calendar',
        {
          calendarPermission:
            'ProtestBase uses this only to add the event you chose to your calendar.',
          remindersPermission: false,
        },
      ],
      'expo-localization',
      'expo-status-bar',
      'expo-web-browser',
      '@react-native-community/datetimepicker',
      'expo-image',
      '@maplibre/maplibre-react-native',
      [
        'expo-notifications',
        {
          icon: './assets/images/icons/notification-icon.png',
          color: '#E8445A',
        },
      ],
      [
        'expo-build-properties',
        {
          android: {
            ...(appEnv !== 'production' && { usesCleartextTraffic: true }),
            enableMinifyInReleaseBuilds: true,
            extraProguardRules: [
              '-assumenosideeffects class android.util.Log {',
              '  public static int v(...);',
              '  public static int d(...);',
              '  public static int i(...);',
              '  public static int w(...);',
              '  public static int e(...);',
              '  public static int println(...);',
              '  public static boolean isLoggable(java.lang.String, int);',
              '}',
            ].join('\n'),
          },
        },
      ],
    ],
    experiments: {
      typedRoutes: true,
    },
    owner: OWNER,
  };

  return withOptionalPortraitFeature(
    withDisabledAndroidBackup(withGradleHeap(config))
  ) as ExpoConfig;
};

export const getDynamicAppConfig = (environment: 'development' | 'preview' | 'production') => {
  if (environment === 'production') {
    return {
      name: APP_NAME,
      bundleIdentifier: BUNDLE_IDENTIFIER,
      packageName: PACKAGE_NAME,
      icon: ICON,
      adaptiveIcon: ADAPTIVE_ICON,
      scheme: SCHEME,
    };
  }

  if (environment === 'preview') {
    return {
      name: `${APP_NAME} Preview`,
      bundleIdentifier: `${BUNDLE_IDENTIFIER}.preview`,
      packageName: `${PACKAGE_NAME}.preview`,
      icon: './assets/images/icons/iOS-Prev.png',
      adaptiveIcon: './assets/images/icons/Android-Prev.png',
      scheme: `${SCHEME}-prev`,
    };
  }

  return {
    name: `${APP_NAME} Development`,
    bundleIdentifier: `${BUNDLE_IDENTIFIER}.dev`,
    packageName: `${PACKAGE_NAME}.dev`,
    icon: './assets/images/icons/iOS-Prev.png',
    adaptiveIcon: './assets/images/icons/Android-Prev.png',
    scheme: `${SCHEME}-dev`,
  };
};
