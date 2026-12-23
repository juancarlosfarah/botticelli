// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { expect } from '@playwright/test';

import type { App } from './app';
import { ask } from './prepare';
import { RESEARCHER } from './screens';

/**
 * Makes what a test needs around its own subject, by asking the main process
 * as the forms do. Each function returns the id of what it made. Whatever is
 * left out gets a value that says what it belongs to.
 */
type Values = Record<string, unknown>;

const making =
  (channel: string, kind: string, defaults: (name: string) => Values) =>
  async (app: App, name: string, values: Values = {}): Promise<string> => {
    const reply = await ask<{ id?: string; experiment?: { id: string } }>(
      app,
      channel,
      {
        email: RESEARCHER,
        name,
        description: `The ${kind} ${name}.`,
        ...defaults(name),
        ...values,
      },
    );
    return (reply.id ?? reply.experiment?.id) as string;
  };

const none = (): Values => ({});
const SIMULATED = { provider: 'openai', model: 'simulated-large' };

const makeExchangeTemplate = making(
  'exchange:template:post:one',
  'Exchange',
  (name) => ({
    instructions: `Ask about ${name}.`,
    participantInstructionsOnComplete: `Thank you for ${name}.`,
    assistant: null,
    triggers: [],
    cue: `What about ${name}?`,
    inputType: 'text',
    softLimit: 1,
    hardLimit: 0,
    timeLimit: 0,
  }),
);

export const make = {
  assistant: making(
    'agent:artificial:assistant:post:one',
    'interviewer',
    () => SIMULATED,
  ),
  evaluator: making(
    'agent:artificial:evaluator:post:one',
    'evaluator',
    () => SIMULATED,
  ),
  artificialParticipant: making(
    'agent:artificial:participant:post:one',
    'artificial participant',
    none,
  ),
  humanAssistant: making(
    'agent:human:assistant:post:one',
    'human assistant',
    none,
  ),
  participant: making('agent:human:participant:post:one', 'participant', none),
  /** `evaluator` is an id. */
  trigger: making('trigger:post:one', 'criterion', (name) => ({
    criteria: `The participant says "${name}".`,
  })),
  /** `assistant` is an id, `triggers` a list of ids. */
  async exchangeTemplate(
    app: App,
    name: string,
    values: Values = {},
  ): Promise<string> {
    const id = await makeExchangeTemplate(app, name, values);
    // the known bug `same-channel-twice`: the handler for changes runs as well
    expect((await app.takeErrors()).join()).toContain(
      'not allowed for the update method',
    );
    return id;
  },
  /** `exchangeTemplates` is a list of ids. */
  interactionTemplate: making(
    'interaction:template:post:one',
    'Interaction',
    (name) => ({
      modelInstructions: `Conduct ${name}.`,
      participantInstructions: `Welcome to ${name}.`,
      participantInstructionsOnComplete: `The end of ${name}.`,
      exchangeTemplates: [],
    }),
  ),
  /** `interactionTemplates` and `participants` are lists of ids. */
  experiment: making('experiment:post:one', 'Experiment', (name) => ({
    modelInstructions: `The setting of ${name}.`,
    interactionTemplates: [],
    participants: [],
  })),
  /** `interactionTemplates` and `participants` are lists of ids. */
  simulation: making('simulation:post:one', 'Simulation', () => ({
    interactionTemplates: [],
    participants: [],
  })),
};
