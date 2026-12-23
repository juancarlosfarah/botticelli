// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';

import { recordKeyPress } from './keyPress';

/** A clock that shows these times, one after the other, and then the last. */
const shows = (times: number[]) => (): number =>
  times.length > 1 ? (times.shift() as number) : times[0];

describe('recordKeyPress', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('gives the time at which the page’s clock stood at zero', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_800_000_005_000);
    vi.spyOn(performance, 'now').mockReturnValue(5_000);
    expect(recordKeyPress('a', { timeStamp: 4_990.5 })).toEqual({
      key: 'a',
      timestamp: 4_990.5,
      timeOrigin: 1_800_000_000_000,
    });
  });

  it('is right although the computer does something else in between', () => {
    vi.spyOn(Date, 'now').mockImplementation(
      shows([1_800_000_005_000, 1_800_000_005_070]),
    );
    // 70 ms after the first reading of the other clock
    vi.spyOn(performance, 'now').mockReturnValue(5_070);
    expect(recordKeyPress('a', { timeStamp: 4_990.5 }).timeOrigin).toBe(
      1_800_000_000_000,
    );
  });
});
