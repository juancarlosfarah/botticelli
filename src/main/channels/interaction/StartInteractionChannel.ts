// SPDX-FileCopyrightText: 2024 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';

import { START_INTERACTION_CHANNEL } from '../../../shared/channels';
import { AppDataSource } from '../../data-source';
import { Interaction } from '../../entity/Interaction';
import { findOne } from '../../utils/findOne';
import { StartChannel } from '../common/StartChannel';

export class StartInteractionChannel extends StartChannel<Interaction> {
  constructor() {
    super({
      name: START_INTERACTION_CHANNEL,
      entity: Interaction,
    });
  }

  async handle(
    event: IpcMainEvent,
    request: IpcRequest<Interaction>,
  ): Promise<void> {
    log.debug(`handling ${this.getName()}...`);

    if (!request.responseChannel) {
      request.responseChannel = `${this.getName()}:response`;
    }

    const interactionRepository = AppDataSource.getRepository(Interaction);
    const interaction = await findOne(Interaction, { id: request.params?.id });

    // a second request does not move the time
    if (interaction && !interaction.started) {
      interaction.started = true;
      interaction.startedAt = new Date();
      // without Exchanges there is nothing to go through
      if (!interaction.currentExchange) {
        interaction.completed = true;
        interaction.completedAt = interaction.startedAt;
      }
      await interactionRepository.save(interaction);
    }

    event.sender.send(request.responseChannel, instanceToPlain(interaction));
  }
}
