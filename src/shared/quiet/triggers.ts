// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Triggers of the QuIET model.
 *
 * A Trigger is a per-Exchange rule that decides when the conversation can move
 * on to the next Exchange. After each conversational turn the Trigger checks
 * the state of the Exchange; once it has fired, the participant sees the
 * on-complete instructions and a Done button. Unless a hard limit is set, the
 * participant can keep replying until they press Done.
 *
 * In Botticelli an Exchange's Trigger fires as soon as any of its configured
 * conditions is met:
 *
 * - `replies`: the participant has sent at least `afterReplies` replies in the
 *   Exchange (stored as `softLimit`; the case study used 6, 4 and 1);
 * - `time`: at least `afterSeconds` seconds have elapsed since the Exchange
 *   started (stored as `timeLimit`);
 * - `criterion`: an Evaluator agent judges that a natural-language criterion
 *   has been met (the reusable `Trigger` objects linked to the Exchange).
 *
 * Zero (or a missing value) switches the reply and time conditions off.
 */
export enum TriggerKind {
  Replies = 'replies',
  Time = 'time',
  Criterion = 'criterion',
  /** The experimenter moved the conversation on by hand. */
  Manual = 'manual',
}

export type TriggerSettings = {
  /** Fire after this many participant replies (`softLimit`); 0 = off. */
  afterReplies?: number | null;
  /** Fire this many seconds after the Exchange started (`timeLimit`); 0 = off. */
  afterSeconds?: number | null;
};

export type ExchangeProgress = {
  participantReplies: number;
  startedAt?: Date | string | number | null;
  now?: Date | number;
};

const positive = (value: number | null | undefined): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;

const toMillis = (value: Date | string | number): number =>
  value instanceof Date ? value.getTime() : new Date(value).getTime();

/** Milliseconds elapsed since the Exchange started, or null if it has not. */
export function elapsedMs(progress: ExchangeProgress): number | null {
  if (progress.startedAt === null || progress.startedAt === undefined) {
    return null;
  }
  const started = toMillis(progress.startedAt);
  if (Number.isNaN(started)) {
    return null;
  }
  const now = progress.now === undefined ? Date.now() : toMillis(progress.now);
  return Math.max(0, now - started);
}

/**
 * Evaluates the reply-count and elapsed-time conditions of an Exchange's
 * Trigger. Returns the condition that fired, or null. Criterion conditions
 * need a language model and are evaluated separately.
 */
export function evaluateCountAndTime(
  settings: TriggerSettings,
  progress: ExchangeProgress,
): TriggerKind.Replies | TriggerKind.Time | null {
  const afterReplies = positive(settings.afterReplies);
  if (afterReplies && progress.participantReplies >= afterReplies) {
    return TriggerKind.Replies;
  }
  const afterSeconds = positive(settings.afterSeconds);
  if (afterSeconds) {
    const elapsed = elapsedMs(progress);
    if (elapsed !== null && elapsed >= afterSeconds * 1000) {
      return TriggerKind.Time;
    }
  }
  return null;
}

/**
 * Milliseconds until the time condition fires (0 if it is already due), or
 * null if there is no time condition or the Exchange has not started. Used by
 * the chat to re-check the Trigger when the participant is idle.
 */
export function msUntilTimeTrigger(
  settings: TriggerSettings,
  progress: ExchangeProgress,
): number | null {
  const afterSeconds = positive(settings.afterSeconds);
  const elapsed = elapsedMs(progress);
  if (!afterSeconds || elapsed === null) {
    return null;
  }
  return Math.max(0, afterSeconds * 1000 - elapsed);
}

/** Whether the optional hard limit stops the participant from replying. */
export function reachedHardLimit(
  hardLimit: number | null | undefined,
  participantReplies: number,
): boolean {
  const limit = positive(hardLimit);
  return limit > 0 && participantReplies >= limit;
}

/**
 * Interprets an Evaluator's answer to a criterion. Evaluators are instructed
 * to answer "Yes" or "No", in English or in French; this accepts "Yes",
 * "yes.", "**Yes**" or "Yes, the participant ...", the same with "Oui", and
 * treats anything else as "No".
 */
export function parseCriterionVerdict(
  answer: string | null | undefined,
): boolean {
  if (typeof answer !== 'string') {
    return false;
  }
  return /^[^a-z0-9]*(yes|oui)\b/i.test(answer.trim());
}
