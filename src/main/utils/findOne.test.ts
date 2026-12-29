// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Interaction } from '../entity/Interaction';
import { findInParts } from './findOne';

/** What the database holds; `null` once it is deleted. */
const stored = vi.hoisted(() => ({
  entry: null as Record<string, unknown> | null,
  afterRead: (): void => undefined,
}));
vi.mock('../data-source', () => ({
  AppDataSource: {
    getRepository: (): object => ({
      findOne: async ({
        relations,
      }: {
        relations: object;
      }): Promise<unknown> => {
        const { entry } = stored;
        stored.afterRead();
        if (!entry) return null;
        const wanted = ['id', 'name', ...Object.keys(relations)];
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
  stored.afterRead = (): void => undefined;
});

describe('findInParts', () => {
  it('finds an entry with the relations that are asked for', async () => {
    expect(await findInParts(Interaction, { id: 'an-id' }, relations)).toEqual({
      id: 'an-id',
      name: 'Interview',
      participant: 'Robin',
      exchanges: ['The way'],
    });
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
