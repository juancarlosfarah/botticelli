// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { AppDataSource } from '@main/data-source';
import { Setting } from '@main/entity/Setting';
import { GET_MANY_SETTINGS_CHANNEL } from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';

import { IpcChannel } from '../../interfaces/IpcChannel';

/** Settings belong to one researcher: older ones, of nobody, are no use. */
export class GetManySettingsChannel implements IpcChannel {
  getName(): string {
    return GET_MANY_SETTINGS_CHANNEL;
  }

  async handle(
    event: IpcMainEvent,
    request: IpcRequest<{ email: string }>,
  ): Promise<void> {
    const { email } = request.params ?? {};
    const settings = email
      ? await AppDataSource.getRepository(Setting).findBy({ email })
      : [];
    event.sender.send(request.responseChannel, {
      settings: instanceToPlain(settings),
    });
  }
}
