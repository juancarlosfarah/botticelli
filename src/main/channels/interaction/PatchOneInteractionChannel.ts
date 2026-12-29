// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { AppDataSource } from '@main/data-source';
import { Interaction } from '@main/entity/Interaction';
import { PATCH_ONE_INTERACTION_CHANNEL } from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';

import { findOne } from '../../utils/findOne';
import { PatchOneChannel } from '../common/PatchOneChannel';

export class PatchOneInteractionChannel extends PatchOneChannel {
  constructor() {
    super({
      name: PATCH_ONE_INTERACTION_CHANNEL,
      entity: Interaction,
    });
  }

  async handle(event: IpcMainEvent, request: IpcRequest): Promise<void> {
    if (!request.params) {
      event.sender.send(request.responseChannel, {});
      return;
    }

    const { id, name, description } = request.params;

    await AppDataSource.manager.update(Interaction, id, {
      name,
      description,
    });

    const interaction = await findOne(Interaction, { id }, {}, false);

    event.sender.send(request.responseChannel, instanceToPlain(interaction));
  }
}
