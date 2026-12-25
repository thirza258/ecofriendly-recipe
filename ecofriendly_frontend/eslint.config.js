import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'

// The interface must read rules through useRules() or the loaded ruleset, so
// that configured games show their own content. These lists are the official ones.
const officialContent = [
  { group: ['**/domain/flavors'], importNames: ['FLAVORS', 'FLAVOR_DATA'] },
  {
    group: ['**/domain/ingredients'],
    importNames: ['CATEGORIES', 'CATEGORY_BY_KEY', 'INGREDIENTS', 'INGREDIENTS_BY_ID'],
  },
  { group: ['**/domain/customers'], importNames: ['CUSTOMERS', 'CUSTOMER_BY_ID'] },
  {
    group: ['**/domain/synergies'],
    importNames: ['SYNERGIES', 'SYNERGY_BY_PAIR', 'CONFLICT_RULES', 'CONFLICT_BY_ID'],
  },
  {
    group: ['**/domain/upgrades'],
    importNames: ['UPGRADES', 'UPGRADE_BY_ID', 'EMPLOYEES', 'EMPLOYEE_BY_ID'],
  },
  { group: ['**/domain/events'], importNames: ['EVENTS', 'EVENT_BY_ID'] },
  { group: ['**/domain/achievements'], importNames: ['ACHIEVEMENTS', 'ACHIEVEMENT_BY_ID'] },
  { group: ['**/domain/config'], importNames: ['GAME_CONFIG'] },
].map((entry) => ({
  ...entry,
  message: 'Read this from useRules() so configured games show their own content.',
}))

export default tseslint.config(
  { ignores: ['dist', 'dist-itch', 'playwright-report', 'test-results'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
    },
  },
  {
    files: ['src/game/{components,screens,stores,sprites}/**/*.{ts,tsx}'],
    // Screens that only ever show the official game.
    ignores: ['src/game/screens/{ChallengeKitchen,CreativeKitchen,MainMenu,NewGameScreen}.tsx'],
    rules: {
      'no-restricted-imports': ['error', { patterns: officialContent }],
    },
  },
)
