// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import log from 'electron-log/main';
import _ from 'lodash';
import { EntityManager } from 'typeorm';

import { Agent } from '../entity/Agent';
import { Exchange } from '../entity/Exchange';
import { Experiment } from '../entity/Experiment';
import { Interaction } from '../entity/Interaction';
import { InteractionTemplate } from '../entity/InteractionTemplate';
import { Message } from '../entity/Message';
import { Simulation } from '../entity/Simulation';

/**
 * Creates one participant's Interaction from an Interaction template: a copy
 * of the template's settings, and one Exchange per Exchange template, in
 * order, linked through `next`, each opening with its cue. The Interaction
 * belongs to an Experiment or to a Simulation. The template must be loaded
 * with its Exchange templates (and their Triggers).
 */
export async function instantiateInteraction(
  manager: EntityManager,
  {
    experiment,
    simulation,
    template,
    order,
    participant,
    email,
  }: {
    experiment?: Experiment;
    simulation?: Simulation;
    template: InteractionTemplate;
    order: number;
    participant: Agent;
    email: string;
  },
): Promise<Interaction> {
  const interaction = new Interaction();
  interaction.name = template.name;
  interaction.description = template.description;
  interaction.participant = participant;
  interaction.modelInstructions = template.modelInstructions;
  interaction.participantInstructions = template.participantInstructions;
  interaction.participantInstructionsOnComplete =
    template.participantInstructionsOnComplete;
  interaction.template = template;
  if (experiment) interaction.experiment = experiment;
  if (simulation) interaction.simulation = simulation;
  interaction.order = order;
  interaction.email = email;
  const savedInteraction = await manager.save(interaction);
  log.debug(`saved interaction ${savedInteraction.id}`);

  // saved from last to first, so that each Exchange can point to the next
  const links = _.orderBy(template.exchangeTemplates ?? [], 'order', 'desc');
  const savedExchanges: Exchange[] = [];
  for (const link of links) {
    const exchangeTemplate = link.exchangeTemplate;
    const exchange = new Exchange();
    exchange.template = exchangeTemplate;
    exchange.name = exchangeTemplate.name;
    exchange.description = exchangeTemplate.description;
    exchange.instructions = exchangeTemplate.instructions;
    exchange.cue = exchangeTemplate.cue;
    exchange.inputType = exchangeTemplate.inputType;
    exchange.order = link.order;
    // without a fallback, an Exchange whose template has no Triggers made the
    // Interviewer stop responding
    exchange.triggers = exchangeTemplate.triggers ?? [];
    exchange.assistant = exchangeTemplate.assistant;
    exchange.softLimit = exchangeTemplate.softLimit;
    exchange.hardLimit = exchangeTemplate.hardLimit;
    exchange.timeLimit = exchangeTemplate.timeLimit;
    exchange.participantInstructionsOnComplete =
      exchangeTemplate.participantInstructionsOnComplete;
    exchange.participantInstructionsOnHardComplete =
      exchangeTemplate.participantInstructionsOnHardComplete;
    exchange.interaction = savedInteraction;
    exchange.email = email;
    const next = savedExchanges[savedExchanges.length - 1];
    if (next) {
      exchange.next = next.id;
    }
    const savedExchange = await manager.save(exchange);
    savedExchanges.push(savedExchange);

    // todo: create the cue when the Exchange starts (its createdAt is now
    // the time the Interaction was created)
    if (exchange.cue) {
      const message = new Message();
      message.exchange = savedExchange;
      message.content = exchange.cue;
      message.sender = exchange.assistant;
      await manager.save(message);
    }
  }

  if (savedExchanges.length) {
    savedInteraction.currentExchange =
      savedExchanges[savedExchanges.length - 1].id;
  }
  return manager.save(savedInteraction);
}

/** Loads an Interaction template with what instantiateInteraction needs. */
export async function loadInteractionTemplate(
  manager: EntityManager,
  id: string,
): Promise<InteractionTemplate | null> {
  return manager.findOne(InteractionTemplate, {
    where: { id },
    relations: {
      exchangeTemplates: { exchangeTemplate: { triggers: true } },
    },
  });
}

/**
 * Adds participants to an Experiment: each gets an Interaction for every
 * Interaction template of the Experiment, in order. Participants already
 * in the Experiment are left as they are. Returns how many were added.
 */
export async function addParticipantsToExperiment(
  manager: EntityManager,
  experimentId: string,
  participantIds: string[],
  email: string,
): Promise<number> {
  // without its eager Interactions: saving an Experiment with a stale list
  // of Interactions would detach the ones created here
  const experiment = await manager.findOne(Experiment, {
    where: { id: experimentId },
    relations: {
      participants: true,
      interactionTemplates: { interactionTemplate: true },
    },
    loadEagerRelations: false,
  });
  if (!experiment) {
    throw new Error('Experiment not found.');
  }
  const existing = new Set(
    (experiment.participants ?? []).map((agent) => agent.id),
  );
  const newIds = [...new Set(participantIds)].filter((id) => !existing.has(id));
  if (!newIds.length) {
    return 0;
  }
  const participants = await manager.findBy(
    Agent,
    newIds.map((id) => ({ id })),
  );
  if (participants.length !== newIds.length) {
    throw new Error('Some participants were not found.');
  }

  const templates: { template: InteractionTemplate; order: number }[] = [];
  for (const link of _.orderBy(
    experiment.interactionTemplates ?? [],
    'order',
    'asc',
  )) {
    if (!link.interactionTemplate?.id) continue;
    const template = await loadInteractionTemplate(
      manager,
      link.interactionTemplate.id,
    );
    if (template) {
      templates.push({ template, order: link.order });
    }
  }

  for (const participant of participants) {
    for (const { template, order } of templates) {
      await instantiateInteraction(manager, {
        experiment,
        template,
        order,
        participant,
        email,
      });
    }
  }

  await manager
    .createQueryBuilder()
    .relation(Experiment, 'participants')
    .of(experiment)
    .add(participants);
  return participants.length;
}
