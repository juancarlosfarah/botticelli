// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { Random } from './random';

/**
 * What the personas say. Every sentence was written for these tests, about a
 * walk around a lake that nobody took. The study was about something else, so
 * that no sentence here can be mistaken for a participant's.
 */
const SENTENCES = [
  'Not much.',
  'Hard to say.',
  'It was sunny.',
  'I kept walking.',
  'The lake was flat.',
  'I counted seven ducks.',
  'The path was mostly gravel.',
  "I didn't bring a map.",
  'We passed a small red boat.',
  'My shoes were still a bit wet.',
  'There was a kiosk that sold ice cream.',
  'At the bridge I stopped to tie my laces.',
  'I think the whole loop is about three kilometres.',
  'The trees on the north side are taller and darker.',
  'A dog ran into the water and came back with a stick.',
  'Later the clouds moved in, so I put my jacket back on.',
];

const countWords = (text: string): number => text.split(/\s+/).length;

/** A reply with as many words as asked, made of whole sentences if possible. */
export function lakeReply(words: number, random: Random): string {
  const sentences: string[] = [];
  let left = words;
  while (left > 0) {
    const fitting = SENTENCES.filter((sentence) => {
      const length = countWords(sentence);
      return (
        !sentences.includes(sentence) &&
        // leave nothing, or enough for another sentence
        (length === left || length <= left - 2)
      );
    });
    if (!fitting.length) break;
    const sentence = random.pick(fitting);
    sentences.push(sentence);
    left -= countWords(sentence);
  }
  return sentences.join(' ');
}
