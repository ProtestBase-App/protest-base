// Jest setup file

// ============================================================================
// axios 1.15.0+ fetch adapter compatibility fix
// ============================================================================
// axios 1.15.0 prefers the fetch adapter when ReadableStream is globally available.
// Expo's ReadableStream polyfill throws "Cannot cancel a stream that already has a reader"
// during axios's adapter detection. Removing ReadableStream from globals forces axios
// to fall back to the http adapter for all tests.
delete global.ReadableStream;

// ============================================================================
// Extended matchers
// ============================================================================
require('@testing-library/jest-native/extend-expect');

// ============================================================================
// Async utility timeout
// ============================================================================
// waitFor/findBy give up after 1s, and a worker busy loading a module stalls for longer:
// PostalCodes_FR.ts is 1.5 MB and loads inside a waitFor, which failed unrelated tests at
// random on a cold cache. Configured in a factory rather than with a plain require so a
// suite that never uses RNTL does not load it, and a suite that mocks react-native still
// loads it after its own mock.
jest.mock('@testing-library/react-native', () => {
  const actual = jest.requireActual('@testing-library/react-native');
  actual.configure({ asyncUtilTimeout: 5000 });
  return actual;
});

// ============================================================================
// Expo module mocks
// ============================================================================
jest.mock('expo-font');
jest.mock('expo-asset');

jest.mock('react-native-url-polyfill/auto', () => ({}));

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn().mockResolvedValue(undefined),
  impactAsync: jest.fn().mockResolvedValue(undefined),
  notificationAsync: jest.fn().mockResolvedValue(undefined),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('expo-image', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    Image: (props) => React.createElement(View, props),
  };
});

// expo-image-picker and expo-calendar are NOT globally mocked here because
// utils/__tests__/permissionHelpers.test.ts uses jest.mock() auto-mock which
// conflicts with manual factory mocks. Tests that need these should mock locally.

jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn().mockResolvedValue({ type: 'cancel' }),
}));

jest.mock('expo-linking', () => ({
  openURL: jest.fn().mockResolvedValue(undefined),
  createURL: jest.fn((path) => `exp://localhost:8081/${path}`),
  canOpenURL: jest.fn().mockResolvedValue(true),
}));

// expo-network: default to fully-online so connectivity-aware screens render
// normally. Tests simulate offline by overriding useNetworkState per-test.
jest.mock('expo-network', () => ({
  useNetworkState: jest.fn(() => ({
    isConnected: true,
    isInternetReachable: true,
    type: 'WIFI',
  })),
  getNetworkStateAsync: jest
    .fn()
    .mockResolvedValue({ isConnected: true, isInternetReachable: true, type: 'WIFI' }),
  addNetworkStateListener: jest.fn(() => ({ remove: jest.fn() })),
  NetworkStateType: {
    NONE: 'NONE',
    UNKNOWN: 'UNKNOWN',
    CELLULAR: 'CELLULAR',
    WIFI: 'WIFI',
    BLUETOOTH: 'BLUETOOTH',
    ETHERNET: 'ETHERNET',
    WIMAX: 'WIMAX',
    VPN: 'VPN',
    OTHER: 'OTHER',
  },
}));

jest.mock('expo-application', () => ({
  nativeApplicationVersion: '1.0.0',
  nativeBuildVersion: '1',
}));

jest.mock('expo-constants', () => ({
  default: {
    expoConfig: {
      extra: { eas: { projectId: 'test-project-id' } },
    },
  },
}));

// ============================================================================
// Navigation mocks
// ============================================================================
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    navigate: jest.fn(),
    canGoBack: jest.fn().mockReturnValue(true),
    canDismiss: jest.fn().mockReturnValue(false),
    dismiss: jest.fn(),
    dismissAll: jest.fn(),
    setParams: jest.fn(),
  },
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    navigate: jest.fn(),
    canGoBack: jest.fn().mockReturnValue(true),
    dismiss: jest.fn(),
    dismissAll: jest.fn(),
    setParams: jest.fn(),
  }),
  useLocalSearchParams: jest.fn().mockReturnValue({}),
  useGlobalSearchParams: jest.fn().mockReturnValue({}),
  useSegments: jest.fn().mockReturnValue([]),
  usePathname: jest.fn().mockReturnValue('/'),
  useNavigation: jest.fn().mockReturnValue({
    setOptions: jest.fn(),
    goBack: jest.fn(),
    navigate: jest.fn(),
    getParent: jest.fn(),
    // Returns the unsubscribe function, like the real one.
    addListener: jest.fn(() => jest.fn()),
  }),
  useFocusEffect: jest.fn((callback) => {
    // Faithful to @react-navigation: the focus callback runs as an effect
    // after commit (never during render — a render-phase setState inside it
    // would loop), re-runs when the callback identity changes, and its
    // return value is treated as cleanup.
    const React = require('react');
    React.useEffect(() => callback(), [callback]);
  }),
  Redirect: ({ href }) => {
    const React = require('react');
    const { Text } = require('react-native');
    return React.createElement(Text, { testID: 'redirect' }, `Redirect to ${href}`);
  },
  Link: ({ children, href, ...props }) => {
    const React = require('react');
    const { Text } = require('react-native');
    return React.createElement(Text, props, children);
  },
  Stack: {
    Screen: () => null,
    Protected: ({ children }) => children,
  },
  Tabs: {
    Screen: () => null,
  },
  // expo-router 56 absorbed these react-navigation exports
  ThemeProvider: ({ children }) => children,
  DarkTheme: { dark: true, colors: {} },
  DefaultTheme: { dark: false, colors: {} },
}));

// ============================================================================
// Native component mocks
// ============================================================================
jest.mock('react-native-worklets', () => ({
  __esModule: true,
  default: {},
}));

jest.mock('react-native-reanimated', () => {
  const React = require('react');
  const { View, Text, Image, ScrollView, FlatList } = require('react-native');

  const createMockSharedValue = (init) => {
    const sv = { value: init, addListener: jest.fn(), removeListener: jest.fn() };
    return sv;
  };

  const identity = jest.fn((v) => v);

  const mockEasing = {
    linear: identity,
    ease: identity,
    quad: identity,
    cubic: identity,
    poly: jest.fn(() => identity),
    sin: identity,
    circle: identity,
    exp: identity,
    elastic: jest.fn(() => identity),
    back: jest.fn(() => identity),
    bounce: identity,
    // Real bezier returns an EasingFunctionFactory ({ factory() }) in v3+.
    bezier: jest.fn(() => ({ factory: () => identity })),
    in: jest.fn((e) => e || identity),
    out: jest.fn((e) => e || identity),
    inOut: jest.fn((e) => e || identity),
  };

  const animatedComponent = (Component) => {
    const AnimatedComp = React.forwardRef((props, ref) =>
      React.createElement(Component, { ...props, ref })
    );
    AnimatedComp.displayName = `Animated(${
      Component.displayName || Component.name || 'Component'
    })`;
    return AnimatedComp;
  };

  return {
    __esModule: true,
    default: {
      View: animatedComponent(View),
      Text: animatedComponent(Text),
      Image: animatedComponent(Image),
      ScrollView: animatedComponent(ScrollView),
      FlatList: animatedComponent(FlatList),
      createAnimatedComponent: animatedComponent,
    },
    useSharedValue: jest.fn(createMockSharedValue),
    useAnimatedStyle: jest.fn((styleFactory) => {
      try {
        return styleFactory();
      } catch {
        return {};
      }
    }),
    useDerivedValue: jest.fn((fn) => createMockSharedValue(fn())),
    useAnimatedGestureHandler: jest.fn(() => ({})),
    // Required by react-native-gesture-handler's GestureDetector: its
    // reanimatedWrapper sniffs for `useSharedValue` and, finding it, takes the
    // "Reanimated is installed" path — which then calls these. Without them any
    // component rendering a GestureDetector throws.
    useEvent: jest.fn(() => ({})),
    useHandler: jest.fn(() => ({ context: {}, doDependenciesDiffer: false, useWeb: false })),
    useComposedEventHandler: jest.fn(() => ({})),
    setGestureState: jest.fn(),
    useAnimatedScrollHandler: jest.fn(() => ({})),
    withTiming: jest.fn((value) => value),
    withSpring: jest.fn((value) => value),
    withDecay: jest.fn(() => 0),
    withDelay: jest.fn((_, value) => value),
    withSequence: jest.fn((...args) => args[args.length - 1]),
    withRepeat: jest.fn((value) => value),
    cancelAnimation: jest.fn(),
    useReducedMotion: jest.fn(() => false),
    runOnJS: jest.fn(
      (fn) =>
        (...args) =>
          fn(...args)
    ),
    runOnUI: jest.fn((fn) => fn),
    interpolate: jest.fn((val) => val),
    Extrapolation: { CLAMP: 'clamp', EXTEND: 'extend', IDENTITY: 'identity' },
    Easing: mockEasing,
    FadeIn: { duration: jest.fn().mockReturnThis(), delay: jest.fn().mockReturnThis() },
    FadeOut: { duration: jest.fn().mockReturnThis(), delay: jest.fn().mockReturnThis() },
    FadeInDown: { duration: jest.fn().mockReturnThis() },
    FadeOutUp: { duration: jest.fn().mockReturnThis() },
    // Paired with FadeInDown for bottom-anchored surfaces (Toast).
    FadeOutDown: { duration: jest.fn().mockReturnThis() },
    SlideInRight: { duration: jest.fn().mockReturnThis() },
    SlideOutLeft: { duration: jest.fn().mockReturnThis() },
    SlideOutRight: { duration: jest.fn().mockReturnThis() },
    SlideInDown: (() => {
      const builder = {};
      builder.duration = jest.fn(() => builder);
      builder.easing = jest.fn(() => builder);
      builder.delay = jest.fn(() => builder);
      return builder;
    })(),
    SlideOutDown: (() => {
      const builder = {};
      builder.duration = jest.fn(() => builder);
      builder.easing = jest.fn(() => builder);
      builder.delay = jest.fn(() => builder);
      return builder;
    })(),
    Layout: { duration: jest.fn().mockReturnThis() },
    ZoomIn: { duration: jest.fn().mockReturnThis() },
    ZoomOut: { duration: jest.fn().mockReturnThis() },
    createAnimatedComponent: animatedComponent,
  };
});

// ============================================================================
// expo-file-system mock
// ============================================================================
jest.mock('expo-file-system', () => ({
  File: class {
    exists = true;
  },
}));

// ============================================================================
// react-native-keyboard-controller mock
// ============================================================================
// The shipped mock is an exported object, not self-registering, so wire it up here.
jest.mock('react-native-keyboard-controller', () =>
  require('react-native-keyboard-controller/jest')
);

// ============================================================================
// @gorhom/bottom-sheet mock
// ============================================================================
// BottomSheetModal is imperative (no `visible` prop), so the mock tracks its
// own shown state via present()/dismiss(): a sheet's visibility in tests then
// mirrors the real open/close flow that FiltersSheetShell drives through the
// ref. dismiss()/close()/forceClose() fire onDismiss, matching how swipe-down /
// backdrop-tap / hardware-back funnel through onClose at runtime. The scrollable
// and text input map to their RN equivalents; provider/backdrop pass through.
// The footer container is memoized like gorhom's, so a footerComponent that
// does not re-render itself shows stale content here too.
jest.mock('@gorhom/bottom-sheet', () => {
  const React = require('react');
  const { View, ScrollView, TextInput } = require('react-native');

  const animatedFooterPosition = { value: 0, get: () => 0 };
  const BottomSheetFooterContainer = React.memo(({ footerComponent: FooterComponent }) =>
    React.createElement(FooterComponent, { animatedFooterPosition })
  );

  const BottomSheetModal = React.forwardRef((props, ref) => {
    const [shown, setShown] = React.useState(false);
    React.useImperativeHandle(ref, () => ({
      present: () => setShown(true),
      expand: () => setShown(true),
      snapToIndex: () => {},
      snapToPosition: () => {},
      collapse: () => {},
      dismiss: () => {
        setShown(false);
        if (props.onDismiss) props.onDismiss();
      },
      close: () => {
        setShown(false);
        if (props.onDismiss) props.onDismiss();
      },
      forceClose: () => {
        setShown(false);
        if (props.onDismiss) props.onDismiss();
      },
    }));
    return shown
      ? React.createElement(
          View,
          { testID: props.testID },
          props.children,
          props.footerComponent
            ? React.createElement(BottomSheetFooterContainer, {
                footerComponent: props.footerComponent,
              })
            : null
        )
      : null;
  });

  const BottomSheetFooter = ({ children, animatedFooterPosition: _position, ...props }) =>
    React.createElement(View, props, children);
  const BottomSheetScrollView = React.forwardRef(
    ({ enableFooterMarginAdjustment: _adjust, ...props }, ref) =>
      React.createElement(ScrollView, { ...props, ref })
  );
  const BottomSheetTextInput = React.forwardRef((props, ref) =>
    React.createElement(TextInput, { ...props, ref })
  );
  const BottomSheetView = ({ children, ...props }) => React.createElement(View, props, children);
  const BottomSheetBackdrop = (props) => React.createElement(View, props);
  const BottomSheetModalProvider = ({ children }) => children;

  return {
    __esModule: true,
    default: BottomSheetModal,
    BottomSheetModal,
    BottomSheetModalProvider,
    BottomSheetFooter,
    BottomSheetScrollView,
    BottomSheetTextInput,
    BottomSheetView,
    BottomSheetBackdrop,
  };
});

jest.mock('@maplibre/maplibre-react-native', () => {
  const React = require('react');
  const { View } = require('react-native');
  const mockMapView = (props) => React.createElement(View, { testID: 'map-view', ...props });
  const mockCamera = (props) => React.createElement(View, { testID: 'map-camera', ...props });
  return {
    __esModule: true,
    default: {
      MapView: mockMapView,
      Camera: mockCamera,
      setAccessToken: jest.fn(),
    },
    MapView: mockMapView,
    // What components/MapComponents.tsx imports from this package's current API.
    Map: mockMapView,
    Marker: ({ children, ...props }) =>
      React.createElement(View, { testID: 'map-marker', ...props }, children),
    Camera: mockCamera,
    PointAnnotation: ({ children, ...props }) =>
      React.createElement(View, { testID: 'map-point-annotation', ...props }, children),
    Callout: (props) => React.createElement(View, { testID: 'map-callout', ...props }),
    MarkerView: (props) => React.createElement(View, { testID: 'map-marker-view', ...props }),
    setAccessToken: jest.fn(),
  };
});

jest.mock('@expo/vector-icons', () => {
  const React = require('react');
  const { Text } = require('react-native');
  const MockIcon = (props) => React.createElement(Text, props, props.name || 'icon');
  return {
    Ionicons: MockIcon,
    MaterialIcons: MockIcon,
    FontAwesome: MockIcon,
    Feather: MockIcon,
  };
});

jest.mock('@expo/vector-icons/build/vendor/react-native-vector-icons/lib/create-icon-set', () => {
  return () => {
    const React = require('react');
    const { Text } = require('react-native');
    return (props) => React.createElement(Text, props, props.name || 'icon');
  };
});

jest.mock('@react-native-community/datetimepicker', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: (props) =>
      React.createElement(View, { testID: props.testID || 'datetime-picker', ...props }),
  };
});

// ============================================================================
// Alert mock (must be after other RN mocks)
// ============================================================================
jest.mock('@/modules/device-integrity', () => ({
  checkDeviceIntegrityAsync: jest.fn(() =>
    Promise.resolve({ debuggerAttached: false, hooked: false, tampered: false, rooted: false })
  ),
}));

jest.mock('@/modules/session-key', () => ({
  createSessionKeyAsync: jest.fn(() => Promise.resolve()),
  sessionKeyStateAsync: jest.fn(() => Promise.resolve('absent')),
  createSessionKeyProofAsync: jest.fn(() => Promise.resolve(null)),
  deleteSessionKeyAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock('react-native-passkey', () => ({
  Passkey: {
    get: jest.fn(),
    create: jest.fn(),
    isSupported: jest.fn(() => true),
  },
}));

jest.mock('react-native/Libraries/Alert/Alert', () => ({
  alert: jest.fn(),
}));

// The mock above doesn't automatically flow to `import { Alert } from 'react-native'`
// because react-native exposes Alert as a getter that returns undefined in test env.
// Override the getter with a value property pointing to our mock.
Object.defineProperty(require('react-native'), 'Alert', {
  configurable: true,
  writable: true,
  value: require('react-native/Libraries/Alert/Alert'),
});

// ============================================================================
// Silence noisy warnings in test output
// ============================================================================
const originalWarn = console.warn;
console.warn = (...args) => {
  const msg = typeof args[0] === 'string' ? args[0] : '';
  if (
    msg.includes('componentWillReceiveProps') ||
    msg.includes('componentWillMount') ||
    msg.includes('Require cycle')
  ) {
    return;
  }
  originalWarn.call(console, ...args);
};
