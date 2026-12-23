// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { edges } from './edge';
import catalog from './personas.json';
import { type Random, seeded } from './random';
import numbers from './ranges.json';
import { lakeReply } from './text';
import { type KeyPress, type Rhythm, type } from './typing';

/**
 * Who takes part in the tests' interviews. `personas.json` describes them,
 * for the tests and for the dashboard; this file makes them act.
 *
 * The personas of the study take part like its participants did as a group:
 * how much they write and how long their interviews take is what its article
 * reports. How they type is invented, and so is which persona is low, typical
 * or high on what. `ranges.json` has the numbers. The other personas do what
 * no participant of the study did, or what the study cannot tell, to reach
 * the edge cases.
 */
export type Action =
  | { do: 'type'; keys: KeyPress[] }
  /** Text from elsewhere: with the usual keys, or without any. */
  | { do: 'paste'; text: string; by: 'keys' | 'mouse' }
  /** Text from an input method, which shows other text on the way there. */
  | { do: 'compose'; steps: string[]; text: string }
  /** Goes away, and comes back. */
  | { do: 'leave'; how: 'back' | 'reload' | 'quit' | 'crash' }
  | { do: 'send'; with: 'Enter' | 'button' };

export type Persona = {
  id: string;
  name: string;
  /**
   * In each Interaction of the case study: how many replies the persona sends
   * after a Trigger has fired, one in each of the first Exchanges.
   */
  extraReplies: number[];
  /** Whether it sends a second reply before the first one is answered. */
  sendsTwice?: boolean;
  /**
   * What the persona does to give its nth reply of an Interaction, counted
   * from 0. It ends with a send.
   */
  reply: (random: Random, n: number) => Action[];
  /**
   * The persona's next rating, the seconds it takes to decide, and another
   * rating that it chooses first, if it changes its mind.
   */
  rate: (random: Random) => { rating: number; wait: number; instead?: number };
};

type Level = 'low' | 'typical' | 'high';
type Range = readonly [number, number];
type Measure = 'replyWords' | Exclude<keyof typeof numbers.invented, 'about'>;

const { study, invented } = numbers;
const ranges = { ...study, ...invented } as unknown as Record<
  Measure | 'interviewMinutes',
  Record<Level, Range>
>;

const rhythmOf = (levels: Record<keyof Rhythm, Level>): Rhythm => ({
  keysPerSecond: ranges.keysPerSecond[levels.keysPerSecond],
  pausesPercent: ranges.pausesPercent[levels.pausesPercent],
  pauseSeconds: ranges.pauseSeconds[levels.pauseSeconds],
  deletionsPercent: ranges.deletionsPercent[levels.deletionsPercent],
});

type StudyPersona = {
  id: string;
  name: string;
  levels: Record<Measure | 'extraReplies', Level>;
  interviewMinutes: Level;
  /** The share of replies sent with the button instead of the Enter key. */
  sendsWithButton: number;
};

function fromStudy({
  id,
  name,
  levels,
  sendsWithButton,
}: StudyPersona): Persona {
  const range = (measure: Measure): Range => ranges[measure][levels[measure]];
  const rhythm = rhythmOf(levels);
  // the study's number is for both interviews, after the familiarization
  const extra = study.extraReplies[levels.extraReplies];
  return {
    id,
    name,
    extraReplies: [0, Math.ceil(extra / 2), Math.floor(extra / 2)],
    reply: (random): Action[] => {
      const words = random.whole(range('replyWords'));
      const [first, ...rest] = type(lakeReply(words, random), rhythm, random);
      const reading = random.between(range('secondsBeforeTyping'));
      return [
        { do: 'type', keys: [{ ...first, wait: reading }, ...rest] },
        {
          do: 'send',
          with: random.next() < sendsWithButton ? 'button' : 'Enter',
        },
      ];
    },
    rate: (random): ReturnType<Persona['rate']> => ({
      rating: random.whole([1, 7]),
      wait: random.between(range('secondsBeforeTyping')),
    }),
  };
}

const STUDY = catalog.filter(
  ({ basedOn }) => basedOn === 'study',
) as unknown as StudyPersona[];

/** The personas that take part as the study's participants did as a group. */
export const STUDY_PERSONAS: Persona[] = STUDY.map(fromStudy);

const EDGES = edges(
  rhythmOf({
    keysPerSecond: 'typical',
    pausesPercent: 'low',
    pauseSeconds: 'low',
    deletionsPercent: 'low',
  }),
);

/** The personas that the study did not have, for the edge cases. */
export const EDGE_PERSONAS: Persona[] = catalog
  .filter(({ basedOn }) => basedOn === 'edge')
  .map(({ id, name }) => ({
    id,
    name,
    extraReplies: [],
    rate: (random): ReturnType<Persona['rate']> => ({
      rating: random.whole([1, 7]),
      wait: 1,
    }),
    ...EDGES[id],
  }));

/** The ranges for a persona, including those that only result. */
export function rangesOf({ id }: Persona): Record<string, Range> {
  const { levels, interviewMinutes } = STUDY.find(
    (candidate) => candidate.id === id,
  ) as StudyPersona;
  const measures = Object.entries({ ...levels, interviewMinutes }).filter(
    ([measure]) => measure !== 'extraReplies',
  );
  return Object.fromEntries(
    measures.map(([measure, level]) => [
      measure,
      ranges[measure as Measure][level],
    ]),
  );
}

/** The persona's own sequence of random numbers, the same in every run. */
export const randomFor = ({ id }: Persona, purpose: string): Random =>
  seeded(`${id}/${purpose}`);
