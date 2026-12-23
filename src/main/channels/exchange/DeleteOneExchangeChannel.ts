// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { DELETE_ONE_EXCHANGE_CHANNEL } from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { IpcMainEvent } from 'electron';

import { AppDataSource } from '../../data-source';
import { Exchange } from '../../entity/Exchange';
import { goOn } from '../../quiet/progress';
import { DeleteOneChannel } from '../common/DeleteOneChannel';

export class DeleteOneExchangeChannel extends DeleteOneChannel {
  constructor() {
    super({
      name: DELETE_ONE_EXCHANGE_CHANNEL,
      entity: Exchange,
    });
  }

  async handle(
    event: IpcMainEvent,
    request: IpcRequest<{ id: string }>,
  ): Promise<void> {
    const id = request.params?.id;
    const repository = AppDataSource.getRepository(Exchange);
    const exchange =
      id &&
      (await repository.findOne({
        where: { id },
        relations: { interaction: true },
        loadEagerRelations: false,
      }));

    // the interview goes on with the Exchange that follows
    if (exchange) {
      await repository.update({ next: id }, { next: exchange.next });
      if (exchange.interaction?.currentExchange === id) {
        await goOn(exchange.interaction, exchange);
      }
    }

    await super.handle(event, request);
  }
}
