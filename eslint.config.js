import js from '@eslint/js'
import prettier from 'eslint-config-prettier'
import sonarjs from 'eslint-plugin-sonarjs'
import tseslint from 'typescript-eslint'

// Syntax rules only: Claude Code generates the plugin types locally, so CI has none to check against.
export default tseslint.config(
  {
    ignores: [
      '.claude-plugin/types/**',
      '.planning/**',
      '.claude/**',
      'coverage/**',
      'reports/**',
      '.stryker-tmp/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...tseslint.configs.stylistic,
  sonarjs.configs.recommended,
  prettier,
  {
    rules: {
      // Token shapes read best as one spelled-out pattern each.
      'sonarjs/concise-regex': 'off',
      'sonarjs/regex-complexity': 'off',
    },
  },
)
