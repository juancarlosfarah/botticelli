// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';

import { POST_ONE_HUMAN_PARTICIPANT_CHANNEL } from '../../../../../shared/channels';
import { AppDataSource } from '../../../../data-source';
import { HumanParticipant } from '../../../../entity/HumanParticipant';
import { PostOneChannel } from '../../../common/PostOneChannel';

export class PostOneHumanParticipantChannel extends PostOneChannel {
  constructor() {
    super({
      name: POST_ONE_HUMAN_PARTICIPANT_CHANNEL,
      entity: HumanParticipant,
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

    const agent = new HumanParticipant();
    agent.name = name;
    agent.description = description;
    agent.modelInstructions = modelInstructions ?? '';
    agent.email = email;

    await AppDataSource.manager.save(agent);
    event.sender.send(request.responseChannel, instanceToPlain(agent));
  }
}
