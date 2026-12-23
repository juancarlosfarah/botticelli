// SPDX-FileCopyrightText: 2024 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { START_EXCHANGE_CHANNEL } from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';

import { AppDataSource } from '../../data-source';
import { Exchange } from '../../entity/Exchange';
import { StartChannel } from '../common/StartChannel';

export class StartExchangeChannel extends StartChannel<Exchange> {
  constructor() {
    super({
      name: START_EXCHANGE_CHANNEL,
      entity: Exchange,
    });
  }

  async handle(
    event: IpcMainEvent,
    request: IpcRequest<Exchange>,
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

    const repository = AppDataSource.getRepository(Exchange);
    // the page can ask twice, even at once: the first time counts
    if (id) {
      await repository.update(
        { id, started: false },
        { started: true, startedAt: new Date() },
      );
    }
    const exchange = await repository.findOne({
      where: { id },
      relations: { triggers: true, interaction: true },
    });

    // todo: error handling

    event.sender.send(request.responseChannel, instanceToPlain(exchange));
  }
}
