// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { AppDataSource } from '../data-source';
import { Exchange } from '../entity/Exchange';
import { Interaction } from '../entity/Interaction';

/**
 * The next Exchange of the plan that is not over yet. Some of those that
 * follow can be over: the researcher may have taken the participant back to an
 * Exchange that had been left out.
 */
async function nextOpen({ next }: Exchange): Promise<string | null> {
  let id: string | null = next;
  while (id) {
    const following = await AppDataSource.getRepository(Exchange).findOne({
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
): Promise<void> {
  interaction.currentExchange = await nextOpen(from);
  if (
    !interaction.currentExchange &&
    interaction.started &&
    !interaction.completed
  ) {
    interaction.completed = true;
    interaction.completedAt = new Date();
  }
  await AppDataSource.getRepository(Interaction).save(interaction);
}
