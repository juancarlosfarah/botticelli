// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';
import { DeleteResult, EntityTarget, ObjectLiteral } from 'typeorm';

import { AppDataSource } from '../../data-source';
import { IpcChannel } from '../../interfaces/IpcChannel';
import { deleteWithRecordings } from '../../utils/recordings';

/** Why something cannot be deleted. The interface shows it, translated. */
export const STILL_IN_USE =
  'This cannot be deleted because it is still in use.';

type DeleteOneChannelType = {
  name: string;
  entity: EntityTarget<ObjectLiteral>;
  /**
   * What it must not be taken from, with the name of the relation. The
   * database would allow that if a table of its own joins the two.
   */
  usedBy?: [EntityTarget<ObjectLiteral>, string][];
};

export abstract class DeleteOneChannel implements IpcChannel {
  name: string;
  entity: EntityTarget<ObjectLiteral>;
  private readonly usedBy: [EntityTarget<ObjectLiteral>, string][];

  protected constructor({ name, entity, usedBy = [] }: DeleteOneChannelType) {
    this.name = name;
    this.entity = entity;
    this.usedBy = usedBy;
  }

  getName(): string {
    return this.name;
  }

  protected remove(id: string): Promise<DeleteResult> {
    return AppDataSource.manager.delete(this.entity, { id });
  }

  async handle(event: IpcMainEvent, request: IpcRequest): Promise<void> {
    log.debug(`handling ${this.name}...`);

    const id = request.params?.id;

    // debugging
    log.debug(`using id:`, id);

    // without an id, this would find every one
    for (const [entity, relation] of id ? this.usedBy : []) {
      const isUsed = await AppDataSource.getRepository(entity).exist({
        where: { [relation]: { id } },
        loadEagerRelations: false,
      });
      if (isUsed) throw new Error(STILL_IN_USE);
    }

    try {
      const instance = await deleteWithRecordings(() => this.remove(id));
      event.sender.send(request.responseChannel, instanceToPlain(instance));
    } catch (error) {
      if (/FOREIGN KEY constraint failed/.test(String(error))) {
        throw new Error(STILL_IN_USE);
      }
      throw error;
    }
  }
}
