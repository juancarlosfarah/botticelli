// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { EntityManager } from 'typeorm';

import { Agent } from '../entity/Agent';
import { ArtificialAssistant } from '../entity/ArtificialAssistant';
import { ArtificialEvaluator } from '../entity/ArtificialEvaluator';
import { ExchangeTemplate } from '../entity/ExchangeTemplate';
import { Experiment } from '../entity/Experiment';
import { ExperimentInteractionTemplate } from '../entity/ExperimentInteractionTemplate';
import { InteractionTemplate } from '../entity/InteractionTemplate';
import { InteractionTemplateExchangeTemplate } from '../entity/InteractionTemplateExchangeTemplate';
import { Trigger } from '../entity/Trigger';
import { AgentPlan, ImportPlan } from './planImport';

const lookup = <T>(map: Map<string, T>, key: string, what: string): T => {
  const value = map.get(key);
  if (!value) {
    // the validator checks every reference, so this means a bug
    throw new Error(`Unknown ${what} "${key}".`);
  }
  return value;
};

/**
 * Creates the components of an import plan, owned by `email`. Run it in a
 * transaction, so that a failed import leaves nothing behind.
 */
export async function applyImportPlan(
  manager: EntityManager,
  plan: ImportPlan,
  email: string,
): Promise<Experiment> {
  const saveAgent = async (
    agent: ArtificialAssistant | ArtificialEvaluator,
    item: AgentPlan,
  ): Promise<Agent> => {
    agent.email = email;
    agent.name = item.name;
    agent.description = item.description;
    if (item.model) {
      Object.assign(agent, item.model);
    }
    return manager.save(agent);
  };

  const interviewers = new Map<string, Agent>();
  for (const item of plan.interviewers) {
    interviewers.set(
      item.key,
      await saveAgent(new ArtificialAssistant(), item),
    );
  }
  const evaluators = new Map<string, Agent>();
  for (const item of plan.evaluators) {
    evaluators.set(item.key, await saveAgent(new ArtificialEvaluator(), item));
  }

  const triggers = new Map<string, Trigger>();
  for (const item of plan.triggers) {
    const trigger = new Trigger();
    trigger.email = email;
    trigger.name = item.name;
    trigger.description = item.description;
    trigger.criteria = item.criteria;
    trigger.evaluator = lookup(evaluators, item.evaluator, 'evaluator');
    triggers.set(item.key, await manager.save(trigger));
  }

  const exchangeTemplates = new Map<string, ExchangeTemplate>();
  for (const item of plan.exchangeTemplates) {
    const template = new ExchangeTemplate();
    template.email = email;
    template.name = item.name;
    template.description = item.description;
    template.instructions = item.instructions;
    template.cue = item.cue;
    template.inputType = item.inputType;
    template.softLimit = item.softLimit;
    template.hardLimit = item.hardLimit;
    template.timeLimit = item.timeLimit;
    template.participantInstructionsOnComplete =
      item.participantInstructionsOnComplete;
    template.participantInstructionsOnHardComplete =
      item.participantInstructionsOnHardComplete;
    if (item.assistant) {
      template.assistant = lookup(interviewers, item.assistant, 'interviewer');
    }
    template.triggers = item.triggers.map((key) =>
      lookup(triggers, key, 'criterion'),
    );
    exchangeTemplates.set(item.key, await manager.save(template));
  }

  const interactionTemplates = new Map<string, InteractionTemplate>();
  for (const item of plan.interactionTemplates) {
    const template = new InteractionTemplate();
    template.email = email;
    template.name = item.name;
    template.description = item.description;
    template.modelInstructions = item.modelInstructions;
    template.participantInstructions = item.participantInstructions;
    template.participantInstructionsOnComplete =
      item.participantInstructionsOnComplete;
    const savedTemplate = await manager.save(template);
    await manager.save(
      item.exchangeTemplates.map((key, order) => {
        const link = new InteractionTemplateExchangeTemplate();
        link.interactionTemplate = savedTemplate;
        link.exchangeTemplate = lookup(exchangeTemplates, key, 'exchange');
        link.order = order;
        return link;
      }),
    );
    interactionTemplates.set(item.key, savedTemplate);
  }

  const experiment = new Experiment();
  experiment.email = email;
  experiment.name = plan.experiment.name;
  experiment.description = plan.experiment.description;
  experiment.modelInstructions = plan.experiment.modelInstructions;
  experiment.participants = [];
  const savedExperiment = await manager.save(experiment);
  await manager.save(
    plan.experiment.interactionTemplates.map((key, order) => {
      const link = new ExperimentInteractionTemplate();
      link.experiment = savedExperiment;
      link.interactionTemplate = lookup(
        interactionTemplates,
        key,
        'interaction',
      );
      link.order = order;
      return link;
    }),
  );
  return savedExperiment;
}
