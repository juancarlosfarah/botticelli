// SPDX-FileCopyrightText: 2025 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { PATCH_ONE_ARTIFICIAL_PARTICIPANT_CHANNEL } from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';

import { PatchOneAgentParams } from '../../../../../shared/interfaces/Agent';
import { AppDataSource } from '../../../../data-source';
import { ArtificialParticipant } from '../../../../entity/ArtificialParticipant';
import { definedOnly } from '../../../../utils/definedOnly';
import { PatchOneChannel } from '../../../common/PatchOneChannel';

export class PatchOneArtificialParticipantChannel extends PatchOneChannel {
  constructor() {
    super({
      name: PATCH_ONE_ARTIFICIAL_PARTICIPANT_CHANNEL,
      entity: ArtificialParticipant,
    });
  }

  async handle(
    event: IpcMainEvent,
    request: IpcRequest<PatchOneAgentParams>,
  ): Promise<void> {
    if (!request.responseChannel) {
      request.responseChannel = `${this.getName()}:response`;
    }

    // todo: error handling
    if (!request.params) {
      event.sender.send(request.responseChannel, {});
      return;
    }

    const { id, description, name, modelInstructions } = request.params;

    // update the agent
    await AppDataSource.manager.update(
      ArtificialParticipant,
      id,
      definedOnly({ description, name, modelInstructions }),
    );

    // get the updated agent
    const repository = AppDataSource.getRepository(this.entity);
    const agent = await repository.findOneBy({ id });

    // return the updated agent to the frontend
    event.sender.send(request.responseChannel, instanceToPlain(agent));
  }
}
