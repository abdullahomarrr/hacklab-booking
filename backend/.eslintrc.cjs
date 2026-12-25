module.exports = {
  root: true,
  plugins: ['@typescript-eslint', 'import'],
  extends: ['airbnb-typescript/base', 'plugin:@typescript-eslint/recommended', 'plugin:import/typescript', 'prettier'],
  parser: '@typescript-eslint/parser',
  parserOptions: {
    project: './tsconfig.eslint.json',
  },
  ignorePatterns: ['out', 'node_modules'],
  rules: {
    'prefer-template': 'warn',
    'import/no-extraneous-dependencies': ['error', { devDependencies: ['dev/**', 'tests/**', 'vitest.config.ts'] }],
  },
};
