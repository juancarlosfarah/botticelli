// SPDX-FileCopyrightText: 2024 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';
import { IsNull } from 'typeorm';

import { START_INTERACTION_CHANNEL } from '../../../shared/channels';
import { AppDataSource } from '../../data-source';
import { Interaction } from '../../entity/Interaction';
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

    // todo: error handling
    if (!request.params) {
      return;
    }

    const { id } = request.params;

    const repository = AppDataSource.getRepository(Interaction);
    if (id) {
      const now = new Date();
      // the page can ask twice, even at once: the first time counts
      await repository.update(
        { id, started: false },
        { started: true, startedAt: now },
      );
      // without Exchanges there is nothing to go through
      await repository.update(
        { id, currentExchange: IsNull(), completed: false },
        { completed: true, completedAt: now },
      );
    }
    const interaction = await repository.findOneBy({ id });

    // todo: error handling

    event.sender.send(request.responseChannel, instanceToPlain(interaction));
  }
}
