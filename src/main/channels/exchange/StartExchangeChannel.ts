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

    const id = request.params?.id;
    // the page can ask twice, even at once: the first time counts
    if (id) {
      await AppDataSource.getRepository(Exchange).update(
        { id, started: false },
        { started: true, startedAt: new Date() },
      );
    }
    const exchange = await findOne(
      Exchange,
      { id },
      { triggers: true, interaction: true },
    );

    event.sender.send(request.responseChannel, instanceToPlain(exchange));
  }
}
