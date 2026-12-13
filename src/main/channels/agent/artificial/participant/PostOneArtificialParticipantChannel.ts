// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';

import { POST_ONE_ARTIFICIAL_PARTICIPANT_CHANNEL } from '../../../../../shared/channels';
import { AppDataSource } from '../../../../data-source';
import { ArtificialParticipant } from '../../../../entity/ArtificialParticipant';
import { PostOneChannel } from '../../../common/PostOneChannel';

export class PostOneArtificialParticipantChannel extends PostOneChannel {
  constructor() {
    super({
      name: POST_ONE_ARTIFICIAL_PARTICIPANT_CHANNEL,
      entity: ArtificialParticipant,
    });
  }

  async handle(event: IpcMainEvent, request: IpcRequest): Promise<void> {
    if (!request.responseChannel) {
      request.responseChannel = `${this.getName()}:response`;
    }

    const { description, name, email, modelInstructions } = request.params;

    if (!email) {
      event.sender.send(request.responseChannel, {
        error: 'Missing email',
      });
      return;
    }

    // Basic email validation
    if (email && !email.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)) {
      event.sender.send(request.responseChannel, {
        error: 'Invalid email format',
      });
      return;
    }

    const agent = new ArtificialParticipant();
    agent.name = name;
    agent.description = description;
    agent.modelInstructions = modelInstructions ?? '';
    agent.email = email;

    await AppDataSource.manager.save(agent);
    event.sender.send(request.responseChannel, instanceToPlain(agent));
  }
}
