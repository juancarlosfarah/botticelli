// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';
import { EntityTarget, ObjectLiteral } from 'typeorm';

import { AppDataSource } from '../../data-source';
import { IpcChannel } from '../../interfaces/IpcChannel';
import { deleteWithRecordings } from '../../utils/recordings';

/** Why something cannot be deleted. The interface shows it, translated. */
export const STILL_IN_USE =
  'This cannot be deleted because it is still in use.';

type DeleteOneChannelType = {
  name: string;
  entity: EntityTarget<ObjectLiteral>;
};

export abstract class DeleteOneChannel implements IpcChannel {
  name: string;
  entity: EntityTarget<ObjectLiteral>;

  protected constructor({ name, entity }: DeleteOneChannelType) {
    this.name = name;
    this.entity = entity;
  }

  getName(): string {
    return this.name;
  }

  async handle(event: IpcMainEvent, request: IpcRequest): Promise<void> {
    log.debug(`handling ${this.name}...`);

    if (!request.responseChannel) {
      request.responseChannel = `${this.name}:response`;
    }
    const id = request.params?.id;

    // debugging
    log.debug(`using id:`, id);

    try {
      const instance = await deleteWithRecordings(() =>
        AppDataSource.manager.delete(this.entity, { id }),
      );
      event.sender.send(request.responseChannel, instanceToPlain(instance));
    } catch (error) {
      if (/FOREIGN KEY constraint failed/.test(String(error))) {
        throw new Error(STILL_IN_USE);
      }
      throw error;
    }
  }
}
