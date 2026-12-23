// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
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
): Promise<Entity | null> => {
  const values = Object.values(query ?? {});
  if (!query || !values.length || values.some((value) => value == null)) {
    return null;
  }
  return AppDataSource.getRepository(entity).findOne({
    where: query,
    relations,
  });
};
