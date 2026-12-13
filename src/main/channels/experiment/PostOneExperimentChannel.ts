// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { POST_ONE_EXPERIMENT_CHANNEL } from '@shared/channels';
import { PostOneExperimentParams } from '@shared/interfaces/Experiment';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';
import { In } from 'typeorm';

import { AppDataSource } from '../../data-source';
import { Agent } from '../../entity/Agent';
import { Experiment } from '../../entity/Experiment';
import { ExperimentInteractionTemplate } from '../../entity/ExperimentInteractionTemplate';
import {
  instantiateInteraction,
  loadInteractionTemplate,
} from '../../quiet/instantiate';
import { PostOneChannel } from '../common/PostOneChannel';

export class PostOneExperimentChannel extends PostOneChannel {
  constructor() {
    super({
      name: POST_ONE_EXPERIMENT_CHANNEL,
      entity: Experiment,
    });
  }

  async handle(
    event: IpcMainEvent,
    request: IpcRequest<PostOneExperimentParams>,
  ): Promise<void> {
    log.debug(`handling ${this.getName()}...`);

    if (!request.responseChannel) {
      request.responseChannel = `${this.getName()}:response`;
    }

    // todo: error handling
    if (!request.params) {
      event.sender.send(request.responseChannel, {});
      return;
    }

    // repositories
    const experimentRepository = AppDataSource.getRepository(Experiment);
    const agentRepository = AppDataSource.getRepository(Agent);
    const experimentInteractionTemplateRepository = AppDataSource.getRepository(
      ExperimentInteractionTemplate,
    );

    const {
      description,
      interactionTemplates,
      name,
      participants,
      email,
      modelInstructions,
    } = request.params;

    if (!email) {
      event.sender.send(request.responseChannel, {
        error: 'Missing email',
      });
      return;
    }

    // Basic email validation
    if (email && !email.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)) {
      event.sender.send(request.responseChannel, {
        error: 'Invalid email format',
      });
      return;
    }

    const experiment = new Experiment();
    experiment.name = name;
    experiment.description = description;
    experiment.modelInstructions = modelInstructions ?? '';
    experiment.email = email;

    // participants
    log.debug(`linking ${participants?.length} participants`);
    const savedParticipants = await agentRepository.findBy({
      id: In(participants),
    });
    experiment.participants = savedParticipants;

    // save the experiment with basic properties (name, description, participants)
    const savedExperiment = await experimentRepository.save(experiment);

    // interactions
    log.debug(`linking ${interactionTemplates?.length} interactions`);

    // accumulate experiment interaction templates to be saved in the database
    const experimentInteractionTemplates: ExperimentInteractionTemplate[] = [];

    // assuming interaction templates are received in order
    let interactionTemplateIndex = 0;
    for (const interactionTemplateId of interactionTemplates) {
      const savedInteractionTemplate = await loadInteractionTemplate(
        AppDataSource.manager,
        interactionTemplateId,
      );

      if (savedInteractionTemplate) {
        const experimentInteractionTemplate =
          new ExperimentInteractionTemplate();
        experimentInteractionTemplate.order = interactionTemplateIndex;
        experimentInteractionTemplate.interactionTemplate =
          savedInteractionTemplate;
        experimentInteractionTemplate.experiment = savedExperiment;
        experimentInteractionTemplates.push(experimentInteractionTemplate);

        // each participant gets their own copy of the interaction
        for (const savedParticipant of savedParticipants) {
          await instantiateInteraction(AppDataSource.manager, {
            experiment: savedExperiment,
            template: savedInteractionTemplate,
            order: interactionTemplateIndex,
            participant: savedParticipant,
            email,
          });
        }
      }

      // update index
      interactionTemplateIndex++;
    }

    await experimentInteractionTemplateRepository.save(
      experimentInteractionTemplates,
    );

    event.sender.send(request.responseChannel, {
      experiment: instanceToPlain(savedExperiment),
    });
  }
}
