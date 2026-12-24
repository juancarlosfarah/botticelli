// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only

export type Order = 'asc' | 'desc';

/** Compares as people do: "apple" comes before "Banana". */
export function getComparator<Key extends PropertyKey>(
  order: Order,
  orderBy: Key,
): (a: { [key in Key]: string }, b: { [key in Key]: string }) => number {
  return order === 'desc'
    ? (a, b): number => b[orderBy].localeCompare(a[orderBy])
    : (a, b): number => a[orderBy].localeCompare(b[orderBy]);
}

/** A sorted copy; what the comparator takes for equal keeps its order. */
export const stableSort = <T>(
  array: readonly T[],
  comparator: (a: T, b: T) => number,
): T[] => [...array].sort(comparator);
