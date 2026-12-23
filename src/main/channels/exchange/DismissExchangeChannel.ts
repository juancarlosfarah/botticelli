// SPDX-FileCopyrightText: 2024 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { DISMISS_EXCHANGE_CHANNEL } from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';

import { AppDataSource } from '../../data-source';
import { Exchange } from '../../entity/Exchange';
import { Interaction } from '../../entity/Interaction';
import { goOn } from '../../quiet/progress';
import { findOne } from '../../utils/findOne';
import { DismissChannel } from '../common/DismissChannel';

export class DismissExchangeChannel extends DismissChannel<Exchange> {
  constructor() {
    super({
      name: DISMISS_EXCHANGE_CHANNEL,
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

    if (exchange) {
      // a second request, as after a double click, does not move the time
      if (!exchange.dismissed) {
        exchange.dismissed = true;
        exchange.dismissedAt = new Date();
        await repository.save(exchange);
      }

      const interactionRepository = AppDataSource.getRepository(Interaction);
      const interaction = await interactionRepository.findOneBy({
        id: exchange.interaction.id,
      });

      // proceed to the next exchange in the interaction
      if (interaction) {
        await goOn(interaction, exchange);
      }
    }

    event.sender.send(request.responseChannel, instanceToPlain(exchange));
  }
}
