// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { AnyAction, Reducer } from '@reduxjs/toolkit';
import { describe, expect, it, vi } from 'vitest';

import experiments, {
  editExperiment,
  fetchExperiment,
} from './experiment/ExperimentsSlice';
import interactions, {
  editInteraction,
  fetchInteraction,
} from './interaction/InteractionsSlice';
import simulations, {
  editSimulation,
  fetchSimulation,
} from './simulation/SimulationsSlice';

vi.mock('electron-log/renderer', () => ({ default: { debug: vi.fn() } }));
vi.mock('../services/IpcService', () => ({ IpcService: {} }));

const id = 'an-id';
const before = { id, name: 'Before', participants: [{ id: 'robin' }] } as never;
const answer = { id, name: 'After' } as never;

describe('the answer to a new name', () => {
  it.each<[string, Reducer, AnyAction, AnyAction]>([
    [
      'an Experiment',
      experiments,
      fetchExperiment.fulfilled(before, '1', { id }),
      editExperiment.fulfilled(answer, '2', answer),
    ],
    [
      'an Interaction',
      interactions,
      fetchInteraction.fulfilled(before, '1', { id }),
      editInteraction.fulfilled(answer, '2', answer),
    ],
    [
      'a Simulation',
      simulations,
      fetchSimulation.fulfilled(before, '1', { id }),
      editSimulation.fulfilled(answer, '2', answer),
    ],
  ])('leaves what belongs to %s', (_, reducer, fetched, edited) => {
    const { entities } = [fetched, edited].reduce(reducer, undefined);
    expect(entities[id]).toEqual({
      id,
      name: 'After',
      participants: [{ id: 'robin' }],
    });
  });
});
