// SPDX-FileCopyrightText: 2025 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { PATCH_ONE_ARTIFICIAL_EVALUATOR_CHANNEL } from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';

import { PatchOneAgentParams } from '../../../../../shared/interfaces/Agent';
import { AppDataSource } from '../../../../data-source';
import { ArtificialEvaluator } from '../../../../entity/ArtificialEvaluator';
import { ModelColumns, modelColumnsFrom } from '../../../../llm/agentModel';
import { definedOnly } from '../../../../utils/definedOnly';
import { PatchOneChannel } from '../../../common/PatchOneChannel';

export class PatchOneArtificialEvaluatorChannel extends PatchOneChannel {
  constructor() {
    super({
      name: PATCH_ONE_ARTIFICIAL_EVALUATOR_CHANNEL,
      entity: ArtificialEvaluator,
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

    const { id, description, name } = request.params;

    let modelColumns: ModelColumns | undefined;
    try {
      modelColumns = modelColumnsFrom(request.params);
    } catch (error) {
      event.sender.send(request.responseChannel, {
        error: (error as Error).message,
      });
      return;
    }

    // update the agent
    await AppDataSource.manager.update(
      ArtificialEvaluator,
      id,
      definedOnly({ description, name, ...modelColumns }),
    );

    // get the updated agent
    const repository = AppDataSource.getRepository(this.entity);
    const agent = await repository.findOneBy({ id });

    // return the updated agent to the frontend
    event.sender.send(request.responseChannel, instanceToPlain(agent));
  }
}
