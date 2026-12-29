// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';
import { EntityTarget, FindOptionsRelations, ObjectLiteral } from 'typeorm';

import { IpcChannel } from '../../interfaces/IpcChannel';
import { findInParts, findOne } from '../../utils/findOne';

type GetOneChannelType<Entity extends ObjectLiteral> = {
  name: string;
  entity: EntityTarget<Entity>;
  /** What the answer holds besides the entry itself. */
  relations?: FindOptionsRelations<Entity>;
  /** For long lists: reads each relation by itself, and nothing else. */
  inParts?: boolean;
};

export abstract class GetOneChannel<
  Entity extends ObjectLiteral = ObjectLiteral,
> implements IpcChannel
{
  name: string;
  entity: EntityTarget<Entity>;
  relations?: FindOptionsRelations<Entity>;
  inParts: boolean;

  protected constructor({
    name,
    entity,
    relations,
    inParts = false,
  }: GetOneChannelType<Entity>) {
    this.name = name;
    this.entity = entity;
    this.relations = relations;
    this.inParts = inParts;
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

    const find = this.inParts ? findInParts : findOne;
    const instance = await find(this.entity, query, this.relations);

    // debugging
    log.debug(`${this.name} got ${instance?.id}`);

    event.sender.send(request.responseChannel, instanceToPlain(instance));
  }
}
