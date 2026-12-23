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

    const id = request.params?.id;
    // the page can ask twice, even at once: the first time counts
    if (id) {
      await AppDataSource.getRepository(Exchange).update(
        { id, dismissed: false },
        { dismissed: true, dismissedAt: new Date() },
      );
    }
    const exchange = await findOne(
      Exchange,
      { id },
      { triggers: true, interaction: true },
    );

    if (exchange) {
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
