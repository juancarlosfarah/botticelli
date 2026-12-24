// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only

type Ordered = { order?: number };
type OfParticipant = Ordered & { participant?: { id: string } | null };

/**
 * The Interactions of one participant, each at the place of the template that
 * it was made from. One that has been deleted leaves its place empty, and one
 * that belongs to no template comes last.
 */
export function underHeadings<T extends OfParticipant>(
  templates: readonly Ordered[],
  interactions: readonly T[],
  participantId: string,
): (T | undefined)[] {
  const rest = interactions.filter(
    ({ participant }) => participant?.id === participantId,
  );
  const placed = templates.map(({ order }) => {
    const at = rest.findIndex((interaction) => interaction.order === order);
    return at < 0 ? undefined : rest.splice(at, 1)[0];
  });
  return [...placed, ...rest];
}
