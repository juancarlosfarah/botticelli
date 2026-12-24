// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';
import { EntityTarget, FindOptionsRelations, ObjectLiteral } from 'typeorm';

import { AppDataSource } from '../../data-source';
import { IpcChannel } from '../../interfaces/IpcChannel';
import { madeBy } from '../../utils/madeBy';

type GetManyChannelType<Entity extends ObjectLiteral> = {
  name: string;
  entity: EntityTarget<Entity>;
  /** What the list is called in the answer. */
  list: string;
  /** What the answer holds besides the entries themselves. */
  relations?: FindOptionsRelations<Entity>;
  /** False for long lists: what the entity itself asks for multiplies rows. */
  loadEagerRelations?: boolean;
};

/** Answers with all entries of one kind that a researcher finds in the lists. */
export abstract class GetManyChannel<
  Entity extends ObjectLiteral = ObjectLiteral,
> implements IpcChannel
{
  name: string;
  entity: EntityTarget<Entity>;
  list: string;
  relations?: FindOptionsRelations<Entity>;
  loadEagerRelations?: boolean;

  protected constructor({
    name,
    entity,
    list,
    relations,
    loadEagerRelations,
  }: GetManyChannelType<Entity>) {
    this.name = name;
    this.entity = entity;
    this.list = list;
    this.relations = relations;
    this.loadEagerRelations = loadEagerRelations;
  }

  getName(): string {
    return this.name;
  }

  async handle(
    event: IpcMainEvent,
    request: IpcRequest<{ email: string }>,
  ): Promise<void> {
    log.debug(`handling ${this.name}...`);

    const { email } = request.params ?? {};
    const entries = email
      ? await AppDataSource.manager.find<ObjectLiteral>(this.entity, {
          where: { email: madeBy(email) },
          relations: this.relations,
          loadEagerRelations: this.loadEagerRelations,
        })
      : [];
    event.sender.send(request.responseChannel, {
      [this.list]: instanceToPlain(entries),
    });
  }
}
