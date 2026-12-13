// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import InputType from '../../shared/enums/InputType';
import type {
  ExperimentFile,
  FileAgent,
} from '../../shared/experimentFile/format';
import { ModelColumns, modelColumnsFrom } from '../llm/agentModel';

// What an import creates, component by component, with references by key.
// Kept apart from the database so that the mapping from the file to the
// entities can be tested on its own.

export type AgentPlan = {
  key: string;
  name: string;
  description: string;
  model?: ModelColumns;
};

export type TriggerPlan = {
  key: string;
  name: string;
  description: string;
  criteria: string;
  evaluator: string;
};

export type ExchangeTemplatePlan = {
  key: string;
  name: string;
  description: string;
  instructions: string;
  cue: string;
  inputType: InputType;
  softLimit: number;
  hardLimit: number;
  timeLimit: number;
  participantInstructionsOnComplete: string;
  participantInstructionsOnHardComplete: string;
  assistant: string | null;
  triggers: string[];
};

export type InteractionTemplatePlan = {
  key: string;
  name: string;
  description: string;
  modelInstructions: string;
  participantInstructions: string;
  participantInstructionsOnComplete: string;
  exchangeTemplates: string[];
};

export type ImportPlan = {
  interviewers: AgentPlan[];
  evaluators: AgentPlan[];
  triggers: TriggerPlan[];
  exchangeTemplates: ExchangeTemplatePlan[];
  interactionTemplates: InteractionTemplatePlan[];
  experiment: {
    name: string;
    description: string;
    modelInstructions: string;
    interactionTemplates: string[];
  };
  /** What the import leaves out, for the person importing. */
  notices: string[];
};

const agentPlan = (agent: FileAgent): AgentPlan => {
  const model = agent.model ? modelColumnsFrom(agent.model) : undefined;
  return {
    key: agent.key,
    name: agent.name,
    description: agent.prompt,
    ...(model ? { model } : {}),
  };
};

const plural = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

/**
 * Maps a validated experiment file to the components to create. Only the
 * configuration is imported: participants and their conversations stay in
 * the file, since they belong to the study that recorded them.
 */
export function planExperimentImport(file: ExperimentFile): ImportPlan {
  const notices: string[] = [];
  const participants = file.participants?.length ?? 0;
  const sessions = file.sessions?.length ?? 0;
  if (sessions) {
    notices.push(
      `Only the configuration was imported, not the conversations of the ${plural(
        sessions,
        'participant',
        'participants',
      )} in this file.`,
    );
  } else if (participants) {
    notices.push(
      `Only the configuration was imported, not the ${plural(
        participants,
        'participant',
        'participants',
      )} listed in this file.`,
    );
  }

  return {
    interviewers: file.interviewers.map(agentPlan),
    evaluators: file.evaluators.map(agentPlan),
    triggers: file.criteria.map((criterion) => ({
      key: criterion.key,
      name: criterion.name,
      description: criterion.description,
      criteria: criterion.criterion,
      evaluator: criterion.evaluator,
    })),
    exchangeTemplates: file.exchanges.map((exchange) => ({
      key: exchange.key,
      name: exchange.name,
      description: exchange.description,
      instructions: exchange.prompt,
      cue: exchange.cue,
      inputType: exchange.inputType as InputType,
      softLimit: exchange.triggers.replies ?? 0,
      hardLimit: exchange.replyLimit ?? 0,
      timeLimit: exchange.triggers.seconds ?? 0,
      participantInstructionsOnComplete: exchange.messageOnComplete,
      participantInstructionsOnHardComplete: exchange.messageOnReplyLimit,
      assistant: exchange.interviewer,
      triggers: exchange.triggers.criteria ?? [],
    })),
    interactionTemplates: file.interactions.map((interaction) => ({
      key: interaction.key,
      name: interaction.name,
      description: interaction.description,
      modelInstructions: interaction.prompt,
      participantInstructions: interaction.participantInstructions,
      participantInstructionsOnComplete:
        interaction.participantInstructionsOnComplete,
      exchangeTemplates: interaction.exchanges,
    })),
    experiment: {
      name: file.experiment.name,
      description: file.experiment.description,
      modelInstructions: file.experiment.prompt,
      interactionTemplates: file.experiment.interactions,
    },
    notices,
  };
}
