// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import _ from 'lodash';
import {
  EntityTarget,
  FindOptionsRelations,
  FindOptionsWhere,
  ObjectLiteral,
} from 'typeorm';

import { AppDataSource } from '../data-source';

/**
 * The entry that fits a query, if any. TypeORM leaves out a condition without
 * a value, and any entry would fit then: here, none does.
 */
export const findOne = async <Entity extends ObjectLiteral>(
  entity: EntityTarget<Entity>,
  query: FindOptionsWhere<Entity> | null | undefined,
  relations?: FindOptionsRelations<Entity>,
  loadEagerRelations = true,
): Promise<Entity | null> => {
  const values = Object.values(query ?? {});
  if (!query || !values.length || values.some((value) => value == null)) {
    return null;
  }
  return AppDataSource.getRepository(entity).findOne({
    where: query,
    relations,
    loadEagerRelations,
  });
};

/**
 * The same with these relations and no others, each read by itself. Read
 * together, the rows of several lists multiply: the page of an Experiment
 * would need millions with the participants of a whole study.
 */
export const findInParts = async <Entity extends ObjectLiteral>(
  entity: EntityTarget<Entity>,
  query: FindOptionsWhere<Entity> | null | undefined,
  relations: FindOptionsRelations<Entity> = {},
): Promise<Entity | null> => {
  const parts: object[] = [];
  for (const name of Object.keys(relations)) {
    const part = _.pick(relations, name) as FindOptionsRelations<Entity>;
    parts.push(_.pick(await findOne(entity, query, part, false), name));
  }
  // the entry itself comes last, because it may be deleted meanwhile
  const found = await findOne(entity, query, {}, false);
  return found && Object.assign(found, ...parts);
};
