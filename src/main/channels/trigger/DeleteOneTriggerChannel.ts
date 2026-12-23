// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { DELETE_ONE_TRIGGER_CHANNEL } from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { IpcMainEvent } from 'electron';

import { AppDataSource } from '../../data-source';
import { Exchange } from '../../entity/Exchange';
import { ExchangeTemplate } from '../../entity/ExchangeTemplate';
import { Trigger } from '../../entity/Trigger';
import { DeleteOneChannel, STILL_IN_USE } from '../common/DeleteOneChannel';

export class DeleteOneTriggerChannel extends DeleteOneChannel {
  constructor() {
    super({
      name: DELETE_ONE_TRIGGER_CHANNEL,
      entity: Trigger,
    });
  }

  async handle(
    event: IpcMainEvent,
    request: IpcRequest<{ id: string }>,
  ): Promise<void> {
    const id = request.params?.id;
    // the database would delete it from every Exchange that waits for it
    if (id) {
      for (const entity of [Exchange, ExchangeTemplate]) {
        const isUsed = await AppDataSource.getRepository(entity).exist({
          where: { triggers: { id } },
        });
        if (isUsed) {
          throw new Error(STILL_IN_USE);
        }
      }
    }
    await super.handle(event, request);
  }
}
