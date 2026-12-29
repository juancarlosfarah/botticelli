// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { AppDataSource } from '@main/data-source';
import { Simulation } from '@main/entity/Simulation';
import { PATCH_ONE_SIMULATION_CHANNEL } from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';

import { findOne } from '../../utils/findOne';
import { PatchOneChannel } from '../common/PatchOneChannel';

export class PatchOneSimulationChannel extends PatchOneChannel {
  constructor() {
    super({
      name: PATCH_ONE_SIMULATION_CHANNEL,
      entity: Simulation,
    });
  }

  async handle(event: IpcMainEvent, request: IpcRequest): Promise<void> {
    if (!request.params) {
      event.sender.send(request.responseChannel, {});
      return;
    }

    const { id, name, description } = request.params;

    await AppDataSource.manager.update(Simulation, id, {
      name,
      description,
    });

    const simulation = await findOne(Simulation, { id }, {}, false);

    event.sender.send(request.responseChannel, instanceToPlain(simulation));
  }
}
