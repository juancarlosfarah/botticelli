// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';

import { type Protocol, readProtocol } from '../checks/protocol';

/**
 * Small experiments, each with just what its test is about. They reach the
 * app as experiment files, written here after the format's documentation
 * (docs/experiment-file-format.md) without any of the app's code.
 */
export type ModelPlan = {
  provider: string;
  model: string;
  baseUrl?: string;
  parameters?: { temperature?: number; topP?: number; maxTokens?: number };
};

export type ExchangePlan = {
  name?: string;
  description?: string;
  cue?: string;
  prompt?: string;
  inputType?: 'text' | 'voice' | 'scale';
  /** The Trigger's conditions. */
  replies?: number;
  seconds?: number;
  criteria?: { criterion: string; prompt?: string; model?: ModelPlan }[];
  replyLimit?: number;
  messageOnComplete?: string;
  messageOnReplyLimit?: string;
  /** Null for an Exchange without an Interviewer. */
  interviewer?: null;
};

export type InteractionPlan = {
  name?: string;
  description?: string;
  prompt?: string;
  participantInstructions?: string;
  participantInstructionsOnComplete?: string;
  exchanges: ExchangePlan[];
};

export type ExperimentPlan = {
  name?: string;
  description?: string;
  prompt?: string;
  interviewer?: { name?: string; prompt?: string; model?: ModelPlan };
  interactions: InteractionPlan[];
};

export const SIMULATED: ModelPlan = {
  provider: 'openai',
  model: 'simulated-large',
};
/** The model of evaluators, so that their requests are told apart. */
export const JUDGE: ModelPlan = {
  provider: 'openai',
  model: 'simulated-judge',
};

/** An Experiment with one Interaction made of these Exchanges. */
export const oneInteraction = (
  ...exchanges: ExchangePlan[]
): ExperimentPlan => ({ interactions: [{ exchanges }] });

/** A complete interview that takes a persona a few seconds. */
export const shortInterview = (model = SIMULATED): ExperimentPlan => ({
  prompt: 'They have walked around a lake.',
  interviewer: { model },
  interactions: [
    {
      prompt: 'Keep to the walk.',
      exchanges: [
        { replies: 2 },
        { replies: 2, cue: 'And how was the way back?' },
        {
          inputType: 'scale',
          replies: 1,
          cue: 'I would like to walk there again.',
        },
      ],
    },
  ],
});

/** The plan as the content of an experiment file. */
export function experimentFile({
  interactions,
  interviewer,
  ...experiment
}: ExperimentPlan): Record<string, unknown> {
  const evaluators: unknown[] = [];
  const criteria: unknown[] = [];
  const exchanges: unknown[] = [];
  const interactionItems = interactions.map((interaction, i) => ({
    key: `interaction-${i + 1}`,
    name: `Interview ${i + 1}`,
    participantInstructions: 'We will talk about your walk.',
    participantInstructionsOnComplete: 'Thank you for the talk.',
    ...interaction,
    exchanges: interaction.exchanges.map((plan, j) => {
      const key = `exchange-${i + 1}-${j + 1}`;
      const { replies, seconds, criteria: judged = [], ...exchange } = plan;
      exchanges.push({
        key,
        name: `Topic ${i + 1}.${j + 1}`,
        cue: `What did you see on part ${j + 1} of the way?`,
        prompt: `Ask about part ${j + 1} of the way.`,
        interviewer: 'interviewer',
        messageOnComplete: `That was part ${j + 1}. Press **Done** to go on.`,
        ...exchange,
        triggers: {
          ...(replies ? { replies } : {}),
          ...(seconds ? { seconds } : {}),
          criteria: judged.map(({ criterion, prompt, model }, k) => {
            const criterionKey = `criterion-${i + 1}-${j + 1}-${k + 1}`;
            evaluators.push({
              key: criterionKey,
              name: `Evaluator ${i + 1}.${j + 1}.${k + 1}`,
              prompt: prompt ?? 'You read conversations carefully.',
              model: model ?? JUDGE,
            });
            criteria.push({
              key: criterionKey,
              name: `Criterion ${i + 1}.${j + 1}.${k + 1}`,
              criterion,
              evaluator: criterionKey,
            });
            return criterionKey;
          }),
        },
      });
      return key;
    }),
  }));
  return {
    format: 'botticelli-experiment',
    schemaVersion: 1,
    experiment: {
      name: 'A walk around the lake',
      ...experiment,
      interactions: interactionItems.map(({ key }) => key),
    },
    interviewers: [
      {
        key: 'interviewer',
        name: 'Lake interviewer',
        prompt: 'You ask people about their walks.',
        model: SIMULATED,
        ...interviewer,
      },
    ],
    evaluators,
    criteria,
    exchanges,
    interactions: interactionItems,
  };
}

/** Writes the plan into a file, and returns what the file says. */
export function writeExperiment(file: string, plan: ExperimentPlan): Protocol {
  fs.writeFileSync(file, JSON.stringify(experimentFile(plan), null, 2));
  return readProtocol(file);
}
