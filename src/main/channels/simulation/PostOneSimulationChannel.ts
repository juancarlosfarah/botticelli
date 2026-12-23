// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { POST_ONE_SIMULATION_CHANNEL } from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { PostOneSimulationParams } from '@shared/interfaces/Simulation';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';
import { In } from 'typeorm';

import { AppDataSource } from '../../data-source';
import { Agent } from '../../entity/Agent';
import { Simulation } from '../../entity/Simulation';
import { SimulationInteractionTemplate } from '../../entity/SimulationInteractionTemplate';
import {
  instantiateInteraction,
  loadInteractionTemplate,
} from '../../quiet/instantiate';
import { PostOneChannel } from '../common/PostOneChannel';

export class PostOneSimulationChannel extends PostOneChannel {
  constructor() {
    super({
      name: POST_ONE_SIMULATION_CHANNEL,
      entity: Simulation,
    });
  }

  async handle(
    event: IpcMainEvent,
    request: IpcRequest<PostOneSimulationParams>,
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

    const { description, interactionTemplates, name, participants, email } =
      request.params;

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

    const simulation = new Simulation();
    simulation.name = name;
    simulation.description = description;
    simulation.email = email;

    // with all of its interactions, or not at all
    await AppDataSource.transaction(async (manager) => {
      log.debug(`linking ${participants?.length} participants`);
      simulation.participants = await manager.findBy(Agent, {
        id: In(participants),
      });
      await manager.save(simulation);

      // the interaction templates are received in order
      log.debug(`linking ${interactionTemplates?.length} interactions`);
      const links: SimulationInteractionTemplate[] = [];
      for (const interactionTemplateId of interactionTemplates) {
        const template = await loadInteractionTemplate(
          manager,
          interactionTemplateId,
        );
        // one that has been deleted in the meantime
        if (!template) continue;
        const link = new SimulationInteractionTemplate();
        link.order = links.length;
        link.interactionTemplate = template;
        link.simulation = simulation;
        links.push(link);

        // each participant gets their own copy of the interaction
        for (const participant of simulation.participants) {
          await instantiateInteraction(manager, {
            simulation,
            template,
            order: link.order,
            participant,
            email,
          });
        }
      }
      await manager.save(links);
    });

    event.sender.send(request.responseChannel, instanceToPlain(simulation));
  }
}
