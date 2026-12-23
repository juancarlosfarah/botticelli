// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { Trigger } from '@main/entity/Trigger';
import { GET_MANY_TRIGGERS_CHANNEL } from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';

import { AppDataSource } from '../../data-source';
import { madeBy } from '../../utils/madeBy';
import { GetManyChannel } from '../common/GetManyChannel';

export class GetManyTriggersChannel extends GetManyChannel {
  constructor() {
    super({
      name: GET_MANY_TRIGGERS_CHANNEL,
      entity: Trigger,
    });
  }

  // filter the triggers with respect to the user
  async handle(event: IpcMainEvent, request: IpcRequest): Promise<void> {
    log.debug(`handling ${this.getName()} with params:`, request.params);

    if (!request.responseChannel) {
      request.responseChannel = `${this.getName()}:response`;
    }

    const { email } = request.params;

    if (!email) {
      log.error('Email is missing in GetManyTriggersChannel request');
      event.sender.send(request.responseChannel, { triggers: [] });
      return;
    }

    try {
      const triggerRepository = AppDataSource.getRepository(Trigger);

      const triggers = await triggerRepository.find({
        where: { email: madeBy(email) },
      });

      event.sender.send(request.responseChannel, {
        triggers: instanceToPlain(triggers),
      });
    } catch (error) {
      log.error('Error fetching triggers:', error);
      event.sender.send(request.responseChannel, {
        triggers: [],
        error: 'Failed to fetch triggers',
      });
    }
  }
}
