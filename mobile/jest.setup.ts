import '@testing-library/jest-native/extend-expect';
import {
  mockAuthValue,
  mockOfflineSyncValue,
  mockPushNavValue,
} from './__tests__/test-utils/mockContextValues';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('./src/contexts/AuthContext', () => ({
  useAuth: () => mockAuthValue,
  AuthProvider: ({ children }: { children: unknown }) => children,
}));

jest.mock('./src/contexts/DeliverySyncContext', () => ({
  useOfflineSync: () => mockOfflineSyncValue,
  useDeliverySync: jest.fn(),
  useDeliveryOrdersPollingMode: jest.fn(),
  useDeliveryRealtimeStatus: jest.fn(() => 'unconfigured'),
  DeliverySyncProvider: ({ children }: { children: unknown }) => children,
}));

jest.mock('./src/contexts/PushNavigationContext', () => ({
  usePushNavigation: () => mockPushNavValue,
  PushNavigationProvider: ({ children }: { children: unknown }) => children,
}));

jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => jest.fn()),
  fetch: jest.fn(() =>
    Promise.resolve({ isConnected: true, isInternetReachable: true })
  ),
}));

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaProvider: ({ children }: { children: unknown }) => children,
    SafeAreaView: ({ children, ...props }: { children: unknown }) =>
      React.createElement(View, props, children),
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  }),
  usePathname: () => '/',
  useLocalSearchParams: () => ({}),
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('@react-navigation/native', () => {
  const React = require('react');
  return {
    useFocusEffect: jest.fn((callback: () => void | (() => void)) => {
      React.useEffect(() => callback(), [callback]);
    }),
  };
});

jest.mock('expo-constants', () => ({
  isDevice: false,
  expoConfig: { extra: { apiDevUrl: 'http://127.0.0.1:8080' } },
  manifest: null,
  expoGo: null,
}));

jest.mock('react-native-maps', () => {
  const React = require('react');
  const { View } = require('react-native');
  const MockMap = React.forwardRef((props: Record<string, unknown>, ref: unknown) => {
    React.useImperativeHandle(ref, () => ({
      animateToRegion: jest.fn(),
      animateCamera: jest.fn(),
      fitToCoordinates: jest.fn(),
    }));
    return React.createElement(View, props);
  });
  MockMap.displayName = 'MockMapView';
  MockMap.Marker = (props: Record<string, unknown>) => React.createElement(View, props);
  return { __esModule: true, default: MockMap, Marker: MockMap.Marker, PROVIDER_DEFAULT: 'default' };
});

jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn(() => Promise.resolve({ status: 'granted' })),
  getCurrentPositionAsync: jest.fn(() =>
    Promise.resolve({ coords: { latitude: -34.6, longitude: -58.38 } }),
  ),
  watchPositionAsync: jest.fn((_opts, cb) => {
    cb?.({ coords: { latitude: -34.6, longitude: -58.38, heading: 0, speed: 0 } });
    return Promise.resolve({ remove: jest.fn() });
  }),
  Accuracy: { Balanced: 3, High: 4 },
}));

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(() => Promise.resolve({ status: 'granted' })),
  requestPermissionsAsync: jest.fn(() => Promise.resolve({ status: 'granted' })),
  setNotificationHandler: jest.fn(),
}));

jest.mock('@expo/vector-icons', () => {
  const React = require('react');
  const { Text } = require('react-native');
  const MockIcon = ({ name }: { name?: string }) =>
    React.createElement(Text, null, name ?? 'icon');
  return {
    MaterialCommunityIcons: MockIcon,
    MaterialIcons: MockIcon,
    Ionicons: MockIcon,
  };
});
