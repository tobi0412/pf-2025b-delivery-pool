module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  testMatch: ['**/__tests__/**/*.test.(ts|tsx)'],
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    'app/**/*.{tsx}',
    '!**/__tests__/**',
    '!**/node_modules/**',
    '!src/contexts/**',
    '!src/services/supabase-realtime.service.ts',
    '!src/services/push-notification.service.ts',
    '!src/components/PedidoMapView.tsx',
    '!src/components/RiderMapView.tsx',
    '!src/config/api.config.ts',
    '!src/screens/**',
  ],
  coverageReporters: ['text', 'json-summary', 'lcov', 'html'],
  coverageDirectory: 'coverage',
  coverageThreshold: {
    global: {
      lines: 80,
    },
  },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg)',
  ],
};
