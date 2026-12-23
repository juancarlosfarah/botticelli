// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only

module.exports = {
  overrides: [
    {
      // plain JavaScript cannot say what a function returns
      files: ['*.js', '*.cjs', '*.mjs'],
      rules: { '@typescript-eslint/explicit-function-return-type': 'off' },
    },
  ],
};
