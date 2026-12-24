// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Interaction } from '../entity/Interaction';
import { findInParts, findOne } from './findOne';

/** What the database holds; `null` once it is deleted. */
const stored = vi.hoisted(() => ({
  entry: null as Record<string, unknown> | null,
  /** The relations of each query. */
  reads: [] as string[][],
  afterRead: (): void => undefined,
}));
vi.mock('../data-source', () => ({
  AppDataSource: {
    getRepository: (): object => ({
      findOne: async ({
        relations = {},
        loadEagerRelations,
      }: {
        relations?: object;
        loadEagerRelations: boolean;
      }): Promise<unknown> => {
        const { entry } = stored;
        const joined = [
          ...Object.keys(relations),
          ...(loadEagerRelations ? ['experiment'] : []),
        ];
        stored.reads.push(joined);
        stored.afterRead();
        if (!entry) return null;
        const wanted = ['id', 'name', ...joined];
        return Object.fromEntries(wanted.map((key) => [key, entry[key]]));
      },
    }),
  },
}));

const relations = { participant: true, exchanges: true };
beforeEach(() => {
  stored.entry = {
    id: 'an-id',
    name: 'Interview',
    participant: 'Robin',
    exchanges: ['The way'],
    experiment: 'A walk',
  };
  stored.reads = [];
  stored.afterRead = (): void => undefined;
});

describe('findOne', () => {
  it('finds an entry with what always comes with it', async () => {
    expect(await findOne(Interaction, { id: 'an-id' })).toEqual({
      id: 'an-id',
      name: 'Interview',
      experiment: 'A walk',
    });
  });
});

describe('findInParts', () => {
  it('finds an entry with the relations that are asked for', async () => {
    expect(await findInParts(Interaction, { id: 'an-id' }, relations)).toEqual({
      id: 'an-id',
      name: 'Interview',
      participant: 'Robin',
      exchanges: ['The way'],
    });
    // each by itself, and nothing else: their rows would multiply
    expect(stored.reads).toEqual([['participant'], ['exchanges'], []]);
    expect(await findInParts(Interaction, { id: 'an-id' })).toEqual({
      id: 'an-id',
      name: 'Interview',
    });
  });

  it('finds nothing if the entry is deleted meanwhile', async () => {
    stored.afterRead = (): void => {
      stored.entry = null;
    };
    expect(
      await findInParts(Interaction, { id: 'an-id' }, relations),
    ).toBeNull();
  });
});
