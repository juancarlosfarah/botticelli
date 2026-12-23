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

/** Different sentences, with as many words as asked in all. */
function pickSentences(
  words: number,
  from: string[],
  random: Random,
): string[] | null {
  if (!words) return [];
  let fitting = from.filter((sentence) => countWords(sentence) <= words);
  while (fitting.length) {
    const sentence = random.pick(fitting);
    fitting = fitting.filter((other) => other !== sentence);
    const others = pickSentences(
      words - countWords(sentence),
      from.filter((other) => other !== sentence),
      random,
    );
    // otherwise what is left cannot be filled, and another one has to do
    if (others) return [sentence, ...others];
  }
  return null;
}

/** A reply with as many words as asked, made of whole sentences. */
export function lakeReply(words: number, random: Random): string {
  const sentences = pickSentences(words, SENTENCES, random);
  if (!sentences) throw new Error(`no reply here has ${words} words`);
  return sentences.join(' ');
}
