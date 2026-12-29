import js from '@eslint/js';
import globals from 'globals';

export default [
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.jest
      }
    },
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'prefer-const': 'error',
      'no-var': 'error'
    }
  },
  {
    // Command-line scripts report their progress on stdout
    files: ['scripts/**/*.js'],
    rules: { 'no-console': 'off' }
  },
  {
    ignores: ['dist/**', 'node_modules/**', 'examples/**', 'examples-bootstrap/**']
  }
];
