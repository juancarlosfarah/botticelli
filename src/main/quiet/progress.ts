// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { EntityManager } from 'typeorm';

import { AppDataSource } from '../data-source';
import { Exchange } from '../entity/Exchange';
import { Interaction } from '../entity/Interaction';

/**
 * The next Exchange of the plan that is not over yet. Some of those that
 * follow can be over: the researcher may have taken the participant back to an
 * Exchange that had been left out.
 */
async function nextOpen(
  { next }: Exchange,
  manager: EntityManager,
): Promise<string | null> {
  let id: string | null = next;
  while (id) {
    const following = await manager.findOne(Exchange, {
      where: { id },
      loadEagerRelations: false,
    });
    if (!following?.dismissed) {
      break;
    }
    id = following.next;
  }
  return id;
}

/**
 * Takes the participant from this Exchange to the next one. Without a next
 * one, an Interaction that has started is complete.
 */
export async function goOn(
  interaction: Interaction,
  from: Exchange,
  manager: EntityManager = AppDataSource.manager,
): Promise<void> {
  const { id } = interaction;
  const repository = manager.getRepository(Interaction);
  const currentExchange = await nextOpen(from, manager);
  if (currentExchange !== interaction.currentExchange) {
    await repository.update({ id }, { currentExchange });
  }
  if (!currentExchange) {
    // the participant can ask twice, even at once: the first time counts
    await repository.update(
      { id, started: true, completed: false },
      { completed: true, completedAt: new Date() },
    );
  }
}
