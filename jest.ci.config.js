module.exports = {
  preset: 'jest-expo',
  setupFiles: [
    '<rootDir>/jest.streams-fix.js',
    './node_modules/react-native-gesture-handler/jestSetup.js',
  ],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testTimeout: 20000,

  testMatch: [
    '<rootDir>/utils/__tests__/**/*.test.{ts,tsx}',

    '<rootDir>/constants/locales/__tests__/**/*.test.{ts,tsx}',

    '<rootDir>/__integration_tests__/**/*.test.{ts,tsx}',

    '<rootDir>/components/__tests__/**/*.test.{ts,tsx}',

    '<rootDir>/context/__tests__/**/*.test.{ts,tsx}',

    '<rootDir>/hooks/__tests__/**/*.test.{ts,tsx}',

    '<rootDir>/services/__tests__/**/*.test.{ts,tsx}',

    '<rootDir>/app/__tests__/**/*.test.{ts,tsx}',

    '<rootDir>/scripts/__tests__/**/*.test.{ts,tsx}',
  ],

  testPathIgnorePatterns: ['/node_modules/', '\\.bak'],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|@sentry/react-native|native-base|react-native-svg|i18n-js|make-plural|standard-navigation)',
  ],

  collectCoverage: false,
};
