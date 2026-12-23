// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { HeldExchange, Sent } from '../app/interview';
import type { ModelCall } from '../model/simulatedModel';
import type { ProtocolExchange } from './protocol';

/**
 * When an Exchange's Trigger should fire, worked out from its conditions and
 * from what happened. Time has tests of its own: a persona answers too fast
 * for it.
 */
export type Fired = { n: number; by: 'replies' | 'criterion' };

/** What the tests let an evaluator answer when its criterion is met, or not. */
export const MET = 'Yes';
export const NOT_MET = 'No';

/** The model of the Interviewer asks Questions, that of an evaluator judges. */
export const isJudging = (
  { criteria }: ProtocolExchange,
  { model }: ModelCall,
): boolean => criteria.some(({ evaluator }) => evaluator.model.model === model);

const metWith = (exchange: ProtocolExchange, { calls }: Sent): boolean =>
  calls.some((call) => isJudging(exchange, call) && call.answer === MET);

/** The reply that fired the Trigger, or null as long as none has. */
export function firedWith({ exchange, sent }: HeldExchange): Fired | null {
  for (const [n, item] of sent.entries()) {
    if (exchange.replies && n + 1 >= exchange.replies) {
      return { n, by: 'replies' };
    }
    if (metWith(exchange, item)) return { n, by: 'criterion' };
  }
  return null;
}
