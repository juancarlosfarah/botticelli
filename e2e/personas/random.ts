// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Random numbers that are the same in every run: a persona types the same
 * keys with the same rhythm each time, so a failure can be repeated.
 */
export type Random = {
  /** A number from 0 up to, but not including, 1. */
  next(): number;
  /** A number between two bounds. */
  between(range: readonly [number, number]): number;
  /** A whole number between two bounds, both included. */
  whole(range: readonly [number, number]): number;
  pick<T>(items: readonly T[]): T;
};

export function seeded(seed: string): Random {
  // FNV-1a turns the text into a number, mulberry32 into a sequence
  let state = 0x811c9dc5;
  for (const character of seed) {
    state = Math.imul(state ^ (character.codePointAt(0) ?? 0), 0x01000193);
  }
  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
  return {
    next,
    between: ([low, high]) => low + (high - low) * next(),
    whole: ([low, high]) => low + Math.floor((high - low + 1) * next()),
    pick: (items) => items[Math.floor(items.length * next())],
  };
}
