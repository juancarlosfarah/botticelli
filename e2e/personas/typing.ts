// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { Random } from './random';

/**
 * How a persona types: one entry per key, with the time the persona takes
 * before it. Times are those of a person; `app/keyboard.ts` divides all of
 * them by the same factor when it plays them.
 */
export type KeyPress = {
  /** The key's name, as the browser reports it: `a`, `Shift`, `Backspace`… */
  key: string;
  /** Seconds since the previous key. */
  wait: number;
  /** A modifier key is held (`down`) until its `up`, which records nothing. */
  hold?: 'down' | 'up';
};

export type Rhythm = {
  keysPerSecond: readonly [number, number];
  /** Share of keys that come after a pause. */
  pausesPercent: readonly [number, number];
  pauseSeconds: readonly [number, number];
  /** Share of keys that delete. Each deletes a mistake typed just before. */
  deletionsPercent: readonly [number, number];
};

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
/** The keys that need Shift on a US keyboard. */
const SHIFTED = /[A-Z~!@#$%^&*()_+{}|:"<>?]/;
const MISTAKE_LENGTH = [1, 2] as const;

/** The key presses that write `text`, with this persona's rhythm and mistakes. */
export function type(text: string, rhythm: Rhythm, random: Random): KeyPress[] {
  // the longer waits before words lengthen the median wait by about 8%
  const usual = 0.93 / random.between(rhythm.keysPerSecond);
  const pauses = random.between(rhythm.pausesPercent) / 100;
  const deletions = random.between(rhythm.deletionsPercent) / 100;
  // each mistake adds as many wrong keys as deletions, so `deletions` of all
  // keys delete when this share of the characters is mistyped first
  const meanLength = (MISTAKE_LENGTH[0] + MISTAKE_LENGTH[1]) / 2;
  const mistakes = deletions / (1 - 2 * deletions) / meanLength;

  const wait = (startsWord = false): number => {
    if (random.next() < pauses) return random.between(rhythm.pauseSeconds);
    // from half to twice the usual wait, and up to three times that for a word
    const longer = startsWord ? random.between([1, 3]) : 1;
    return usual * 2 ** random.between([-1, 1]) * longer;
  };

  const keys: KeyPress[] = [];
  const press = (character: string, startsWord = false): void => {
    const shift = SHIFTED.test(character);
    if (shift) {
      keys.push({ key: 'Shift', wait: wait(startsWord), hold: 'down' });
    }
    keys.push({ key: character, wait: wait(startsWord && !shift) });
    if (shift) keys.push({ key: 'Shift', wait: 0, hold: 'up' });
  };

  let previous = ' ';
  for (const character of text) {
    if (random.next() < mistakes) {
      const length = random.whole(MISTAKE_LENGTH);
      for (let i = 0; i < length; i += 1) press(random.pick([...LETTERS]));
      for (let i = 0; i < length; i += 1) {
        keys.push({ key: 'Backspace', wait: wait() });
      }
    }
    press(character, previous === ' ');
    previous = character;
  }
  return keys;
}

/** What these key presses make of the text in a text field. */
export function typed(keys: readonly KeyPress[], text = ''): string {
  const characters = [...text];
  let shift = false;
  for (const { key, hold } of keys) {
    if (key === 'Shift') shift = hold === 'down';
    else if (key === 'Backspace') characters.pop();
    else if (key === 'Enter' && shift) characters.push('\n');
    else if ([...key].length === 1) characters.push(key);
  }
  return characters.join('');
}
