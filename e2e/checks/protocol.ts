// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import path from 'path';

/**
 * What an experiment file says, read by the tests on their own: none of the
 * app's code is used, so that a mistake there cannot hide here.
 */
type File = {
  experiment: { name: string; prompt?: string; interactions: string[] };
  interviewers: Agent[];
  evaluators: Agent[];
  criteria: { key: string; criterion: string; evaluator: string }[];
  exchanges: (Omit<
    ProtocolExchange,
    'interviewer' | 'replies' | 'seconds' | 'criteria'
  > & {
    interviewer: string | null;
    triggers: { replies?: number; seconds?: number; criteria?: string[] };
  })[];
  interactions: (Omit<ProtocolInteraction, 'exchanges'> & {
    exchanges: string[];
  })[];
};

export type Agent = {
  key: string;
  name: string;
  prompt: string;
  model: {
    provider: string;
    model: string;
    baseUrl?: string;
    parameters?: Record<string, number>;
  };
};

export type ProtocolExchange = {
  key: string;
  name: string;
  cue: string;
  prompt: string;
  inputType: 'text' | 'voice' | 'scale';
  interviewer: Agent;
  /** Replies after which the Trigger fires, or 0 if they do not count. */
  replies: number;
  /** Seconds after which the Trigger fires, or 0 if time does not count. */
  seconds: number;
  criteria: { criterion: string; evaluator: Agent }[];
  replyLimit?: number;
  messageOnComplete: string;
};

export type ProtocolInteraction = {
  key: string;
  name: string;
  prompt: string;
  participantInstructions: string;
  participantInstructionsOnComplete: string;
  exchanges: ProtocolExchange[];
};

export type Protocol = {
  name: string;
  /** The Experiment prompt. */
  prompt: string;
  interactions: ProtocolInteraction[];
};

/** Stands in for the Interviewer of an Exchange that has none. */
const NOBODY: Agent = {
  key: '',
  name: '',
  prompt: '',
  model: { provider: '', model: '' },
};

const find = <T extends { key: string }>(items: T[], key: string): T => {
  const item = items.find((candidate) => candidate.key === key);
  if (!item) throw new Error(`the experiment file has no "${key}"`);
  return item;
};

export function readProtocol(file: string): Protocol {
  const content = JSON.parse(fs.readFileSync(file, 'utf8')) as File;
  return {
    name: content.experiment.name,
    // every prompt is optional in a file
    prompt: content.experiment.prompt ?? '',
    interactions: content.experiment.interactions.map((interactionKey) => {
      const interaction = find(content.interactions, interactionKey);
      return {
        ...interaction,
        prompt: interaction.prompt ?? '',
        exchanges: interaction.exchanges.map((exchangeKey) => {
          const { triggers, interviewer, ...exchange } = find(
            content.exchanges,
            exchangeKey,
          );
          return {
            ...exchange,
            cue: exchange.cue ?? '',
            prompt: exchange.prompt ?? '',
            messageOnComplete: exchange.messageOnComplete ?? '',
            inputType: exchange.inputType ?? 'text',
            interviewer: interviewer
              ? find(content.interviewers, interviewer)
              : NOBODY,
            // a rating completes its Exchange, whatever the file says
            replies:
              triggers.replies ?? (exchange.inputType === 'scale' ? 1 : 0),
            seconds: triggers.seconds ?? 0,
            criteria: (triggers.criteria ?? []).map((criterionKey) => {
              const { criterion, evaluator } = find(
                content.criteria,
                criterionKey,
              );
              return {
                criterion,
                evaluator: find(content.evaluators, evaluator),
              };
            }),
          };
        }),
      };
    }),
  };
}

const REPOSITORY = path.resolve(__dirname, '..', '..');

/** The protocol of the case study, which the app offers as an example. */
export const CASE_STUDY = path.join(
  REPOSITORY,
  'examples',
  'riph-case-study.botticelli.json',
);
