// SPDX-FileCopyrightText: 2023 the authors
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

    // with all of its interviews, or not at all
    await AppDataSource.transaction(async (manager) => {
      log.debug(`linking ${participants?.length} participants`);
      experiment.participants = await manager.findBy(Agent, {
        id: In(participants),
      });
      await manager.save(experiment);

      // the interaction templates are received in order
      log.debug(`linking ${interactionTemplates?.length} interactions`);
      const links: ExperimentInteractionTemplate[] = [];
      for (const interactionTemplateId of interactionTemplates) {
        const template = await loadInteractionTemplate(
          manager,
          interactionTemplateId,
        );
        // one that has been deleted in the meantime
        if (!template) continue;
        const link = new ExperimentInteractionTemplate();
        link.order = links.length;
        link.interactionTemplate = template;
        link.experiment = experiment;
        links.push(link);

        // each participant gets their own copy of the interaction
        for (const participant of experiment.participants) {
          await instantiateInteraction(manager, {
            experiment,
            template,
            order: link.order,
            participant,
            email,
          });
        }
      }
      await manager.save(links);
    });

    event.sender.send(request.responseChannel, {
      experiment: instanceToPlain(experiment),
    });
  }
}
