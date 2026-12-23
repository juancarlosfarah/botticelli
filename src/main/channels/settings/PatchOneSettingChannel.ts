// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { AppDataSource } from '@main/data-source';
import { Setting } from '@main/entity/Setting';
import { PATCH_ONE_SETTING_CHANNEL } from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { PatchOneSettingParams } from '@shared/interfaces/Setting';
import {
  ModelSettings,
  checkParameters,
  resolveModelSettings,
} from '@shared/llm/providers';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';

import { definedOnly } from '../../utils/definedOnly';
import { PatchOneChannel } from '../common/PatchOneChannel';

export class PatchOneSettingChannel extends PatchOneChannel {
  constructor() {
    super({
      name: PATCH_ONE_SETTING_CHANNEL,
      entity: Setting,
    });
  }

  async handle(
    event: IpcMainEvent,
    request: IpcRequest<PatchOneSettingParams>,
  ): Promise<void> {
    const responseChannel =
      request.responseChannel || `${this.getName()}:response`;

    if (!request.params) {
      event.sender.send(responseChannel, {});
      return;
    }

    const { language, email, defaultModel } = request.params;

    if (!email) {
      event.sender.send(responseChannel, { error: 'Missing email' });
      return;
    }

    if (!email.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)) {
      event.sender.send(responseChannel, { error: 'Invalid email format' });
      return;
    }

    let model: ModelSettings | null | undefined;
    try {
      checkParameters(defaultModel?.parameters);
      model =
        defaultModel === undefined || defaultModel === null
          ? defaultModel
          : resolveModelSettings(defaultModel);
    } catch (error) {
      event.sender.send(responseChannel, { error: (error as Error).message });
      return;
    }

    const repository = AppDataSource.getRepository(this.entity);
    await repository.upsert(
      definedOnly({ email, language, defaultModel: model }),
      ['email'],
    );
    // get the updated setting
    const setting = await repository.findOneBy({ email });

    // return the updated setting to the frontend
    log.debug('Sending response on channel:', responseChannel);
    event.sender.send(responseChannel, instanceToPlain(setting));
  }
}
