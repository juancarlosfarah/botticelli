// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  TriggerKind,
  elapsedMs,
  evaluateCountAndTime,
  msUntilTimeTrigger,
  parseCriterionVerdict,
  reachedHardLimit,
} from './triggers';

const start = new Date('2024-06-21T10:00:00.000Z');
const at = (seconds: number): Date =>
  new Date(start.getTime() + seconds * 1000);

describe('evaluateCountAndTime: reply-count Trigger', () => {
  // the case study fired at 6 (Open Answer), 4 (aspect) and 1 (Likert) replies
  it.each([
    [6, 5, null],
    [6, 6, TriggerKind.Replies],
    [4, 3, null],
    [4, 4, TriggerKind.Replies],
    [1, 0, null],
    [1, 1, TriggerKind.Replies],
  ])('afterReplies=%i, replies=%i → %s', (afterReplies, replies, expected) => {
    expect(
      evaluateCountAndTime({ afterReplies }, { participantReplies: replies }),
    ).toBe(expected);
  });

  it('keeps firing after the threshold, so participants can continue answering', () => {
    expect(
      evaluateCountAndTime({ afterReplies: 4 }, { participantReplies: 9 }),
    ).toBe(TriggerKind.Replies);
  });

  it('is off when the threshold is zero, negative or missing', () => {
    for (const afterReplies of [0, -1, null, undefined, Number.NaN]) {
      expect(
        evaluateCountAndTime({ afterReplies }, { participantReplies: 100 }),
      ).toBeNull();
    }
  });
});

describe('evaluateCountAndTime: elapsed-time Trigger', () => {
  it('fires once the time has elapsed since the Exchange started', () => {
    const settings = { afterSeconds: 90 };
    expect(
      evaluateCountAndTime(settings, {
        participantReplies: 0,
        startedAt: start,
        now: at(89.999),
      }),
    ).toBeNull();
    expect(
      evaluateCountAndTime(settings, {
        participantReplies: 0,
        startedAt: start,
        now: at(90),
      }),
    ).toBe(TriggerKind.Time);
  });

  it('accepts ISO strings and epoch milliseconds for the start time', () => {
    const settings = { afterSeconds: 10 };
    expect(
      evaluateCountAndTime(settings, {
        participantReplies: 0,
        startedAt: start.toISOString(),
        now: at(11),
      }),
    ).toBe(TriggerKind.Time);
    expect(
      evaluateCountAndTime(settings, {
        participantReplies: 0,
        startedAt: start.getTime(),
        now: at(11).getTime(),
      }),
    ).toBe(TriggerKind.Time);
  });

  it('does not fire before the Exchange has started', () => {
    expect(
      evaluateCountAndTime(
        { afterSeconds: 1 },
        { participantReplies: 0, startedAt: null, now: at(100) },
      ),
    ).toBeNull();
  });

  it('reports the reply-count condition first when both are met', () => {
    expect(
      evaluateCountAndTime(
        { afterReplies: 2, afterSeconds: 5 },
        { participantReplies: 2, startedAt: start, now: at(60) },
      ),
    ).toBe(TriggerKind.Replies);
  });

  it('fires on time even if the reply count has not been reached', () => {
    expect(
      evaluateCountAndTime(
        { afterReplies: 6, afterSeconds: 120 },
        { participantReplies: 1, startedAt: start, now: at(121) },
      ),
    ).toBe(TriggerKind.Time);
  });
});

describe('msUntilTimeTrigger', () => {
  it('returns the remaining time, then zero once due', () => {
    const settings = { afterSeconds: 30 };
    expect(
      msUntilTimeTrigger(settings, {
        participantReplies: 0,
        startedAt: start,
        now: at(10),
      }),
    ).toBe(20_000);
    expect(
      msUntilTimeTrigger(settings, {
        participantReplies: 0,
        startedAt: start,
        now: at(45),
      }),
    ).toBe(0);
  });

  it('returns null without a time condition or before the start', () => {
    expect(
      msUntilTimeTrigger(
        {},
        { participantReplies: 0, startedAt: start, now: at(1) },
      ),
    ).toBeNull();
    expect(
      msUntilTimeTrigger({ afterSeconds: 5 }, { participantReplies: 0 }),
    ).toBeNull();
  });
});

describe('elapsedMs', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('counts to this moment, unless another one is given', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: at(7) });
    expect(elapsedMs({ participantReplies: 0, startedAt: start })).toBe(7_000);
    expect(
      elapsedMs({ participantReplies: 0, startedAt: start, now: at(9) }),
    ).toBe(9_000);
  });

  it('never returns a negative duration', () => {
    expect(
      elapsedMs({ participantReplies: 0, startedAt: at(10), now: start }),
    ).toBe(0);
  });

  it('returns null for an unparseable start time', () => {
    expect(
      elapsedMs({ participantReplies: 0, startedAt: 'not a date' }),
    ).toBeNull();
  });
});

describe('reachedHardLimit', () => {
  it('stops replies only when a positive limit is reached', () => {
    expect(reachedHardLimit(0, 50)).toBe(false);
    expect(reachedHardLimit(null, 50)).toBe(false);
    expect(reachedHardLimit(3, 2)).toBe(false);
    expect(reachedHardLimit(3, 3)).toBe(true);
  });
});

describe('parseCriterionVerdict', () => {
  it.each([
    'Yes',
    'yes',
    'Yes.',
    '**Yes**',
    ' "Yes" ',
    'YES, the participant described a location.',
    'Oui',
    '« oui. »',
    'OUI, la personne a décrit un lieu.',
  ])('reads %j as met', (answer) =>
    expect(parseCriterionVerdict(answer)).toBe(true),
  );

  it.each([
    'No',
    'no.',
    'Not yet',
    'Yesterday',
    '',
    'The answer is yes',
    'Non, pas encore',
    'Ouistiti',
  ])('reads %j as not met', (answer) =>
    expect(parseCriterionVerdict(answer)).toBe(false),
  );
});
