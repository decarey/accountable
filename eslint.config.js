import js from '@eslint/js'
import boundaries from 'eslint-plugin-boundaries'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import jsxA11y from 'eslint-plugin-jsx-a11y-x'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '.venv/**',
      'backend/**',
      'course/**',
      'community_contributions/**',
      'assets/**',
      'docs/**',
      'data/**',
      '**/test-results/**',
      'test-reports/**',
      'coverage/**',
      '**/playwright-report/**',
      'frontend/src/api/schema.d.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['scripts/**/*.mjs', 'e2e/**/*.mjs', 'eslint.config.js'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['frontend/src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.flat.recommended.rules },
  },
  // Accessibility rules for the screens (jsx-a11y's recommended set; the -x fork supports ESLint 10).
  { ...jsxA11y.configs.recommended, files: ['frontend/src/**/*.tsx'] },
  {
    files: ['frontend/src/**/*.tsx'],
    rules: {
      // The log box is focused when it opens, so typing starts at once: the daily loop (spec TL1, TL4).
      'jsx-a11y-x/no-autofocus': 'off',
    },
  },
  // No function may be harder to follow than this (docs/STANDARDS.md). ruff's C901 uses the same limit.
  { rules: { complexity: ['error', 15] } },
  {
    files: ['e2e/**/*.ts', 'frontend/vite.config.ts', 'playwright.config.ts'],
    languageOptions: { globals: globals.node },
  },

  // The frontend's dependency directions (AGENTS.md, PLAN 1.0):
  //   features -> components, lib, api, theme; another feature only through its index.ts
  //   components -> lib, theme        api -> lib        lib -> nothing
  {
    files: ['frontend/src/**/*.{ts,tsx}'],
    plugins: { boundaries },
    settings: {
      // Lets the plugin resolve extensionless imports such as '../deals/DealsScreen'.
      // Without it a target is "unknown" and the check silently passes.
      'import/resolver': { node: { extensions: ['.ts', '.tsx', '.d.ts', '.js', '.css'] } },
      'boundaries/elements': [
        { type: 'feature', pattern: 'frontend/src/features/*', capture: ['name'] },
        { type: 'components', pattern: 'frontend/src/components' },
        { type: 'lib', pattern: 'frontend/src/lib' },
        { type: 'api', pattern: 'frontend/src/api' },
        { type: 'theme', pattern: 'frontend/src/theme' },
        { type: 'test-support', pattern: 'frontend/src/test' },
        { type: 'app', pattern: 'frontend/src/*.{ts,tsx,css}', partialMatch: false },
      ],
    },
    rules: {
      'boundaries/dependencies': [
        2,
        {
          default: 'disallow',
          // An import the plugin cannot place in any element is an error, never a silent pass.
          checkUnknownLocals: true,
          policies: [
            {
              from: { element: { type: 'feature' } },
              allow: [
                {
                  to: { element: { types: ['components', 'lib', 'api', 'theme', 'test-support'] } },
                },
                // Another feature, only through its public index.ts. Imports inside one feature are internal.
                { to: { element: { type: 'feature', fileInternalPath: 'index.ts' } } },
              ],
              message:
                'A feature may use components, lib, api and theme, and another feature only through its index.ts.',
            },
            {
              from: { element: { type: 'components' } },
              allow: { to: { element: { types: ['lib', 'theme', 'test-support'] } } },
              message: 'Shared components may use only lib and theme (and test helpers, in tests).',
            },
            {
              from: { element: { type: 'api' } },
              allow: { to: { element: { types: ['lib', 'test-support'] } } },
            },
            { from: { element: { type: 'lib' } }, allow: { to: { element: { type: 'lib' } } } },
            {
              // Test helpers wrap the real providers.
              from: { element: { type: 'test-support' } },
              allow: { to: { element: { types: ['components', 'lib', 'api'] } } },
            },
            {
              // theme holds only theme.css and its contrast test, which reads the css with Vite's ?raw.
              from: { element: { type: 'theme' } },
              allow: { to: { element: { isUnknown: true } } },
            },
            {
              from: { element: { type: 'app' } },
              allow: [
                {
                  to: {
                    element: {
                      types: ['components', 'lib', 'api', 'theme', 'app', 'test-support'],
                    },
                  },
                },
                { to: { element: { type: 'feature', fileInternalPath: 'index.ts' } } },
              ],
            },
          ],
        },
      ],
    },
  },
)
