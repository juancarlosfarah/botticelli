// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { Row } from '../app/database';

/**
 * What the app stores, by its id in the matrix: the table that it is in, and
 * the kind of its rows there if the table holds several.
 */
export const ENTITIES: Record<string, { table: string; type?: string }> = {
  'artificial-assistant': { table: 'agent', type: 'ArtificialAssistant' },
  'artificial-evaluator': { table: 'agent', type: 'ArtificialEvaluator' },
  'artificial-participant': { table: 'agent', type: 'ArtificialParticipant' },
  'human-assistant': { table: 'agent', type: 'HumanAssistant' },
  'human-participant': { table: 'agent', type: 'HumanParticipant' },
  trigger: { table: 'trigger' },
  'exchange-template': { table: 'exchange_template' },
  'interaction-template': { table: 'interaction_template' },
  'interaction-template-exchange-template': {
    table: 'interaction_template_exchange_template',
  },
  experiment: { table: 'experiment' },
  'experiment-interaction-template': {
    table: 'experiment_interaction_template',
  },
  simulation: { table: 'simulation' },
  'simulation-interaction-template': {
    table: 'simulation_interaction_template',
  },
  interaction: { table: 'interaction' },
  exchange: { table: 'exchange' },
  message: { table: 'message' },
  'key-press-event': { table: 'event', type: 'KeyPressEvent' },
  audio: { table: 'audio' },
  setting: { table: 'setting' },
};

/** The rows of an entity. */
export const rowsOf = (
  everything: Record<string, Row[]>,
  id: string,
): Row[] => {
  const { table, type } = ENTITIES[id];
  return everything[table].filter((row) => !type || row.type === type);
};

/** A case of every entity, for `covers`. */
export const everyEntity = (kind: string): string[] =>
  Object.keys(ENTITIES).map((id) => `entities/${id}/${kind}`);
