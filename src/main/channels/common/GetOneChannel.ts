// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';
import { EntityTarget, FindOptionsRelations, ObjectLiteral } from 'typeorm';

import { IpcChannel } from '../../interfaces/IpcChannel';
import { findOne } from '../../utils/findOne';

type GetOneChannelType<Entity extends ObjectLiteral> = {
  name: string;
  entity: EntityTarget<Entity>;
  /** What the answer holds besides the entry itself. */
  relations?: FindOptionsRelations<Entity>;
};

export abstract class GetOneChannel<
  Entity extends ObjectLiteral = ObjectLiteral,
> implements IpcChannel
{
  name: string;
  entity: EntityTarget<Entity>;
  relations?: FindOptionsRelations<Entity>;

  protected constructor({
    name,
    entity,
    relations,
  }: GetOneChannelType<Entity>) {
    this.name = name;
    this.entity = entity;
    this.relations = relations;
  }

  getName(): string {
    return this.name;
  }

  async handle(event: IpcMainEvent, request: IpcRequest): Promise<void> {
    log.debug(`handling ${this.name}...`);

    if (!request.responseChannel) {
      request.responseChannel = `${this.name}:response`;
    }

    // some requests are the query themselves
    const query = request.params?.query ?? request.params;

    // debugging
    log.debug(`using query:`, query);

    const instance = await findOne(this.entity, query, this.relations);

    // debugging
    log.debug(`${this.name} got ${instance?.id}`);

    event.sender.send(request.responseChannel, instanceToPlain(instance));
  }
}
