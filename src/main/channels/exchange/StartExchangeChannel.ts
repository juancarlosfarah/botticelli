// SPDX-FileCopyrightText: 2024 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { START_EXCHANGE_CHANNEL } from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';

import { AppDataSource } from '../../data-source';
import { Exchange } from '../../entity/Exchange';
import { findOne } from '../../utils/findOne';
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

    const repository = AppDataSource.getRepository(Exchange);
    const exchange = await findOne(
      Exchange,
      { id: request.params?.id },
      { triggers: true, interaction: true },
    );

    // a second request does not move the time
    if (exchange && !exchange.started) {
      exchange.started = true;
      exchange.startedAt = new Date();
      await repository.save(exchange);
    }

    event.sender.send(request.responseChannel, instanceToPlain(exchange));
  }
}
