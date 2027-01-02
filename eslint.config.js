// ESLint (flat config): JS + TypeScript recommended rules, React hooks rules, and a few project
// rules that guard engine purity. Run with `npm run lint`.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['dist/', 'dist-e2e/', 'dist-table/', 'ios/', 'node_modules/', 'coverage/', 'playwright-report/', 'test-results/', 'qa-artifacts/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-console': 'error',
    },
  },
  {
    // the engine, rules, solver, scoring and AI must stay UI-free so they run in tests and on any platform
    files: ['src/engine/**', 'src/rules/**', 'src/solver/**', 'src/scoring/**', 'src/ai/**', 'src/stats/**', 'src/tutorial/**', 'src/room/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ group: ['react', 'react-dom', '**/ui/**'], message: 'Engine code must not depend on the UI.' }] }],
    },
  },
  {
    files: ['**/*.{js,mjs}'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ['relay/cloudflare.mjs'],
    languageOptions: { globals: { WebSocketPair: 'readonly', Response: 'readonly' } },
  },
  {
    files: ['tests/**', 'scripts/**'],
    rules: { 'no-console': 'off', '@typescript-eslint/no-explicit-any': 'off', '@typescript-eslint/no-non-null-assertion': 'off' },
  },
);
