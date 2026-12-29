// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { DELETE_ONE_EXCHANGE_CHANNEL } from '@shared/channels';
import { DeleteResult } from 'typeorm';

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

  /** The interview goes on with the Exchange that follows, or stays as it is. */
  protected remove(id: string): Promise<DeleteResult> {
    return AppDataSource.transaction(async (manager) => {
      const exchange =
        id &&
        (await manager.findOne(Exchange, {
          where: { id },
          relations: { interaction: true },
          loadEagerRelations: false,
        }));
      if (exchange) {
        await manager.update(Exchange, { next: id }, { next: exchange.next });
        if (exchange.interaction?.currentExchange === id) {
          await goOn(exchange.interaction, exchange, manager);
        }
      }
      return manager.delete(Exchange, { id });
    });
  }
}
