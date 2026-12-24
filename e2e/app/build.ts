// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { expect } from '@playwright/test';

import { DEFAULT_MODELS, ProviderKind } from '../../src/shared/llm/providers';
import type { Agent, Protocol } from '../checks/protocol';
import {
  type ExperimentPlan,
  type ModelPlan,
  experimentFile,
  writeExperiment,
} from '../experiments/plan';
import type { App } from './app';
import type { Participant } from './interview';
import { make } from './make';
import {
  KINDS,
  type Kind,
  choose,
  field,
  idFromAddress,
  main,
  openNewForm,
  save,
} from './pages';

/** Providers as the forms name them. */
export const PROVIDERS: Record<string, string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  google: 'Google Gemini',
  'openai-compatible': 'OpenAI-compatible',
};

/** Fills in the fields that choose a language model and its parameters. */
export async function fillModel(
  app: App,
  { provider, model, baseUrl, parameters = {} }: ModelPlan,
): Promise<void> {
  await choose(app, 'Provider', PROVIDERS[provider]);
  // The form learns of it a moment later, and then suggests a model. What is
  // typed at that moment would stand behind the suggestion.
  await expect(field(app, 'Model')).toHaveAttribute(
    'placeholder',
    DEFAULT_MODELS[provider as ProviderKind] || 'llama3.1',
  );
  if (baseUrl) await field(app, 'Base URL').fill(baseUrl);
  await field(app, 'Model').fill(model);
  const { temperature, topP, maxTokens } = parameters;
  for (const [label, value] of Object.entries({
    Temperature: temperature,
    'Top P': topP,
    'Max tokens': maxTokens,
  })) {
    await field(app, label).fill(value === undefined ? '' : String(value));
  }
}

/** The one who judges a criterion that is not about judging. */
const JUDGE = 'Judge';

/** Makes what has to exist before the form for a new one can be saved. */
export async function makeNeeded(app: App, { id }: Kind): Promise<void> {
  if (id === 'triggers') await make.evaluator(app, JUDGE);
}

/** Chooses it in the form, and fills in what else has to be there. */
export async function chooseNeeded(app: App, { id }: Kind): Promise<void> {
  if (id !== 'triggers') return;
  await choose(app, 'Evaluator', JUDGE);
  const instructions = field(app, 'Instructions');
  if (!(await instructions.inputValue())) {
    await instructions.fill('Has this been said?');
  }
}

type Texts = Record<string, string | undefined>;

/** Opens the form for a new one of this kind, fills it in and saves it. */
export async function makeInForm(
  app: App,
  kindId: string,
  texts: Texts,
  rest: () => Promise<void> = async (): Promise<void> => undefined,
): Promise<string> {
  const kind = KINDS.find(({ id }) => id === kindId);
  if (!kind) throw new Error(`there is no kind "${kindId}"`);
  await openNewForm(app, kind);
  for (const [label, text] of Object.entries(texts)) {
    if (text) await field(app, label).fill(text);
  }
  await rest();
  await save(app);
  return idFromAddress(app, kind.path);
}

/** The parts of an experiment file, as far as the forms need them. */
type Content = {
  experiment: Texts & { interactions: string[] };
  interviewers: Agent[];
  evaluators: Agent[];
  criteria: { key: string; name: string; criterion: string }[];
  exchanges: (Texts & {
    key: string;
    name: string;
    interviewer: string | null;
    replyLimit?: number;
    triggers: { replies?: number; seconds?: number; criteria: string[] };
  })[];
  interactions: (Texts & { key: string; name: string; exchanges: string[] })[];
};

const INPUT_TYPES: Record<string, string> = {
  text: 'Text',
  voice: 'Voice',
  scale: 'Scale',
};

/**
 * Makes the Experiment by hand: a form for each of its parts, from the
 * Interviewer to the Experiment itself, whose page is open at the end. Returns
 * what a file with the same Experiment says.
 */
export async function buildInForms(
  app: App,
  plan: ExperimentPlan,
  participants: Participant[],
): Promise<{ id: string; protocol: Protocol }> {
  const content = experimentFile(plan) as unknown as Content;
  const named = <T extends { key: string; name: string }>(
    items: T[],
    keys: string[],
  ): string[] =>
    keys.map((key) => (items.find((item) => item.key === key) as T).name);

  for (const { name, prompt, model } of content.interviewers) {
    await makeInForm(
      app,
      'artificial-assistants',
      { Name: name, 'Interviewer prompt': prompt },
      () => fillModel(app, model),
    );
  }
  for (const { name, prompt, model } of content.evaluators) {
    await makeInForm(
      app,
      'artificial-evaluators',
      { Name: name, Description: prompt },
      () => fillModel(app, model),
    );
  }
  for (const {
    name,
    criterion,
    evaluator,
  } of content.criteria as (Content['criteria'][0] & {
    evaluator: string;
  })[]) {
    await makeInForm(
      app,
      'triggers',
      { Name: name, Instructions: criterion },
      () => choose(app, 'Evaluator', ...named(content.evaluators, [evaluator])),
    );
  }
  for (const {
    triggers,
    interviewer,
    replyLimit,
    ...exchange
  } of content.exchanges) {
    await makeInForm(
      app,
      'exchange-templates',
      {
        Name: exchange.name,
        Description: exchange.description,
        'Exchange prompt': exchange.prompt,
        Cue: exchange.cue,
        'Instructions On Complete': exchange.messageOnComplete,
      },
      async () => {
        await choose(
          app,
          'Input Type',
          INPUT_TYPES[exchange.inputType ?? 'text'],
        );
        if (interviewer) {
          await choose(
            app,
            'Interviewer',
            ...named(content.interviewers, [interviewer]),
          );
        }
        for (const [label, value] of Object.entries({
          'After this many participant replies': triggers.replies,
          'After this many seconds': triggers.seconds,
          'Reply limit': replyLimit,
        })) {
          if (value) await field(app, label).fill(String(value));
        }
        if (triggers.criteria.length) {
          await choose(
            app,
            'When a language model judges these criteria met',
            ...named(content.criteria, triggers.criteria),
          );
        }
      },
    );
  }
  for (const interaction of content.interactions) {
    await makeInForm(
      app,
      'interaction-templates',
      {
        Name: interaction.name,
        Description: interaction.description,
        'Interaction prompt': interaction.prompt,
        'Participant Instructions': interaction.participantInstructions,
        'Participant Instructions On Complete':
          interaction.participantInstructionsOnComplete,
      },
      () =>
        choose(
          app,
          'Exchange Templates',
          ...named(content.exchanges, interaction.exchanges),
        ),
    );
  }
  for (const { name, prompt } of participants) {
    await makeInForm(app, 'human-participants', {
      Name: name,
      'Participant prompt': prompt,
    });
  }
  const id = await makeInForm(
    app,
    'experiments',
    {
      Name: content.experiment.name,
      Description: content.experiment.description,
      'Experiment prompt': content.experiment.prompt,
    },
    async () => {
      await choose(
        app,
        'Interactions',
        ...named(content.interactions, content.experiment.interactions),
      );
      await choose(
        app,
        'Participants',
        ...participants.map(({ name }) => name),
      );
    },
  );
  await expect(main(app).getByRole('heading', { level: 2 })).toHaveText(
    'Experiment',
  );
  return {
    id,
    protocol: writeExperiment(app.file('by-hand.botticelli.json'), plan),
  };
}
