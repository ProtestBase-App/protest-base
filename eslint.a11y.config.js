const { defineConfig } = require('eslint/config');
const reactNativeA11y = require('eslint-plugin-react-native-a11y');
const reactHooks = require('eslint-plugin-react-hooks');
const tsParser = require('@typescript-eslint/parser');

module.exports = defineConfig([
  {
    files: ['app/**/*.{ts,tsx}', 'components/**/*.{ts,tsx}'],
    ignores: ['**/__tests__/**', '**/*.test.*'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    plugins: { 'react-native-a11y': reactNativeA11y, 'react-hooks': reactHooks },
    rules: { ...reactNativeA11y.configs.all.rules, 'react-hooks/exhaustive-deps': 'off' },
  },
]);
