// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { AppDataSource } from '@main/data-source';
import { GET_MANY_EXPERIMENTS_CHANNEL } from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';

import { Experiment } from '../../entity/Experiment';
import { madeBy } from '../../utils/madeBy';
import { GetManyChannel } from '../common/GetManyChannel';

export class GetManyExperimentsChannel extends GetManyChannel {
  constructor() {
    super({
      name: GET_MANY_EXPERIMENTS_CHANNEL,
      entity: Experiment,
    });
  }

  async handle(event: IpcMainEvent, request: IpcRequest): Promise<void> {
    if (!request.responseChannel) {
      request.responseChannel = `${this.getName()}:response`;
    }

    const { email } = request.params;

    if (!email) {
      event.sender.send(request.responseChannel, { experiments: [] });
      return;
    }

    try {
      const experimentRepository = AppDataSource.getRepository(Experiment);

      const experiments = await experimentRepository.find({
        where: { email: madeBy(email) },
        loadEagerRelations: false,
      });

      event.sender.send(request.responseChannel, {
        experiments: instanceToPlain(experiments),
      });
    } catch (error) {
      console.error('Error fetching experiments:', error);
      event.sender.send(request.responseChannel, {
        experiments: [],
        error: 'Failed to fetch experiments',
      });
    }
  }
}
