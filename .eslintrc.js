module.exports = {
  root: true,
  ignorePatterns: ['/android/app/build/', '/android/build/'],
  extends: '@react-native',
  overrides: [
    {
      // Test code only. A promise that is not awaited (render, fireEvent, act,
      // userEvent, findBy*, waitFor, expect().resolves, ...) can let a test
      // pass without checking anything or end the Jest run early. The rule is
      // type-aware, so these files are parsed with the TypeScript project.
      // See docs/TESTING.md.
      files: [
        '*.{spec,test}.{ts,tsx}',
        '**/__{mocks,tests}__/**/*.{ts,tsx}',
        'jest.setup.ts',
      ],
      parserOptions: {
        project: './tsconfig.json',
        tsconfigRootDir: __dirname,
      },
      rules: {
        // `void` is not an accepted way to silence a floating promise.
        '@typescript-eslint/no-floating-promises': [
          'error',
          { ignoreVoid: false },
        ],
        // Nor is an eslint-disable comment for this rule (or a blanket one).
        'eslint-comments/no-restricted-disable': [
          'error',
          '@typescript-eslint/no-floating-promises',
        ],
        // Nor is an inline configuration comment (`/* eslint <rule>: ... */`),
        // which can turn a rule off, make it a warning or change its options.
        // Only these directives are allowed; the rule above still applies.
        'eslint-comments/no-use': [
          'error',
          {
            allow: [
              'eslint-disable',
              'eslint-disable-line',
              'eslint-disable-next-line',
              'eslint-enable',
            ],
          },
        ],
      },
    },
  ],
};
