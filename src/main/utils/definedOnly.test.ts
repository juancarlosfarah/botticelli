// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { expect, it } from 'vitest';

import { definedOnly } from './definedOnly';

it('leaves out what is not defined, and nothing else', () => {
  expect(
    Object.entries(
      definedOnly({ a: undefined, b: null, c: 0, d: '', e: false, f: 'x' }),
    ),
  ).toEqual([
    ['b', null],
    ['c', 0],
    ['d', ''],
    ['e', false],
    ['f', 'x'],
  ]);
});
