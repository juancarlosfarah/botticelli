// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { underHeadings } from './underHeadings';

const [robin, kim] = [{ id: 'robin' }, { id: 'kim' }];
const templates = [{ order: 0 }, { order: 1 }, { order: 2 }];
const of = (
  participant: { id: string } | null,
  id: string,
  order: number,
): { participant: typeof participant; id: string; order: number } => ({
  participant,
  id,
  order,
});
const ids = (
  interactions: ReturnType<typeof of>[],
  headings = templates,
): (string | undefined)[] =>
  underHeadings(headings, interactions, 'robin').map((found) => found?.id);

describe('the Interactions of a participant', () => {
  it('stand under the headings of their templates, in any order', () => {
    expect(
      ids([
        of(robin, 'third', 2),
        of(kim, 'of somebody else', 0),
        of(robin, 'first', 0),
        of(null, 'of nobody', 1),
        of(robin, 'second', 1),
      ]),
    ).toEqual(['first', 'second', 'third']);
  });

  it('stay there if another one has been deleted', () => {
    expect(ids([of(robin, 'first', 0), of(robin, 'third', 2)])).toEqual([
      'first',
      undefined,
      'third',
    ]);
    expect(ids([])).toEqual([undefined, undefined, undefined]);
  });

  it('are all there, also those without a heading of their own', () => {
    const interactions = [
      of(robin, 'first', 0),
      of(robin, 'another', 0),
      of(robin, 'later', 7),
    ];
    expect(ids(interactions)).toEqual([
      'first',
      undefined,
      undefined,
      'another',
      'later',
    ]);
    expect(ids(interactions, [])).toEqual(['first', 'another', 'later']);
  });
});
