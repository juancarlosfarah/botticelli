// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { KeyPressData } from '@shared/interfaces/Event';

/**
 * When the page's clock stood at zero. That clock, which `timeStamp` is from,
 * stops while the computer sleeps, so `performance.timeOrigin` does not lead to
 * the right time afterwards. A busy computer can do something else between the
 * two readings, which makes the difference too small, never too large: the
 * largest of a few is right.
 */
const zeroOfPageClock = (): number =>
  Math.max(...[1, 2, 3].map(() => Date.now() - performance.now()));

/**
 * What is recorded of a key press, or of a rating that is chosen. Has to be
 * called while the event is handled, before the computer can sleep again.
 */
export const recordKeyPress = (
  key: string,
  { timeStamp }: { timeStamp: number },
): KeyPressData => ({
  timestamp: timeStamp,
  key,
  timeOrigin: zeroOfPageClock(),
});
