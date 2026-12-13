// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ArtificialEvaluator } from '@main/entity/ArtificialEvaluator';
import { POST_ONE_ARTIFICIAL_EVALUATOR_CHANNEL } from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';

import { AppDataSource } from '../../../../data-source';
import { ModelColumns, modelColumnsFrom } from '../../../../llm/agentModel';
import { PostOneChannel } from '../../../common/PostOneChannel';

export class PostOneArtificialEvaluatorChannel extends PostOneChannel {
  constructor() {
    super({
      name: POST_ONE_ARTIFICIAL_EVALUATOR_CHANNEL,
      entity: ArtificialEvaluator,
    });
  }

  async handle(event: IpcMainEvent, request: IpcRequest): Promise<void> {
    if (!request.responseChannel) {
      request.responseChannel = `${this.getName()}:response`;
    }

    const { description, name, email } = request.params;

    let modelColumns: ModelColumns | undefined;
    try {
      modelColumns = modelColumnsFrom(request.params);
    } catch (error) {
      event.sender.send(request.responseChannel, {
        error: (error as Error).message,
      });
      return;
    }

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

    const agent = new ArtificialEvaluator();
    agent.name = name;
    agent.description = description;
    agent.email = email;
    if (modelColumns) {
      Object.assign(agent, modelColumns);
    }

    await AppDataSource.manager.save(agent);
    event.sender.send(request.responseChannel, instanceToPlain(agent));
  }
}
