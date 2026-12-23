// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { expect, test } from '@playwright/test';

import { CASE_STUDY, readProtocol } from '../checks/protocol';
import { covers } from '../matrix/matrix';
import {
  type Persona,
  STUDY_PERSONAS,
  randomFor,
  rangesOf,
} from '../personas/personas';
import { type KeyPress, typed } from '../personas/typing';

/** Tests of the suite itself, which need no app. */
const [, ...interviews] = readProtocol(CASE_STUDY).interactions;

type Interview = { replies: KeyPress[][]; ratings: number[] };

/** What the persona does in one of the case study's two interviews. */
function take(
  persona: Persona,
  { key, exchanges }: (typeof interviews)[number],
  extraReplies: number,
): Interview {
  const random = randomFor(persona, key);
  const taken: Interview = { replies: [], ratings: [] };
  for (const [index, { inputType, replies }] of exchanges.entries()) {
    if (inputType === 'scale') {
      taken.ratings.push(persona.rate(random).wait);
      continue;
    }
    const all = replies + Number(index < extraReplies);
    for (let n = 0; n < all; n += 1) {
      taken.replies.push(
        persona
          .reply(random, taken.replies.length)
          .flatMap((action) => (action.do === 'type' ? action.keys : []))
          // letting go of a key is not recorded
          .filter(({ hold }) => hold !== 'up'),
      );
    }
  }
  return taken;
}

const sum = (values: number[]): number =>
  values.reduce((total, value) => total + value, 0);
const mean = (values: number[]): number => sum(values) / values.length;
const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2
    ? sorted[middle]
    : mean([sorted[middle - 1], sorted[middle]]);
};

/** The measures of `ranges.json`, defined as they were for the participants. */
function measure(persona: Persona): Record<string, number> {
  // the first number of extra replies is for the familiarization
  const both = interviews.map((interview, index) =>
    take(persona, interview, persona.extraReplies[index + 1]),
  );
  const all = both.flatMap(({ replies }) => replies);
  const keys = all.flat();
  const gaps = all.flatMap(([, ...rest]) => rest.map(({ wait }) => wait));
  const pauses = gaps.filter((gap) => gap >= 2);
  // from the first reply to the last rating
  const seconds = both.map(
    ({ replies: [, ...afterFirst], ratings }) =>
      sum(afterFirst.flat().map(({ wait }) => wait)) + sum(ratings),
  );
  return {
    replyWords: mean(all.map((reply) => typed(reply).split(/\s+/).length)),
    keysPerSecond: 1 / median(gaps),
    pausesPercent: (100 * pauses.length) / gaps.length,
    pauseSeconds: median(pauses),
    deletionsPercent:
      (100 * keys.filter(({ key }) => key === 'Backspace').length) /
      keys.length,
    secondsBeforeTyping: median(all.map(([first]) => first.wait)),
    interviewMinutes: mean(seconds) / 60,
  };
}

for (const persona of STUDY_PERSONAS) {
  test(
    `${persona.name} takes part within its ranges`,
    {
      annotation: covers('personas/study/normal', 'personas/study/repeatable'),
    },
    () => {
      const measured = measure(persona);
      const outside = Object.entries(rangesOf(persona)).filter(
        ([name, [low, high]]) =>
          !(measured[name] >= low && measured[name] <= high),
      );
      expect(outside, JSON.stringify(measured)).toEqual([]);
      expect(measure(persona)).toEqual(measured);
    },
  );
}
