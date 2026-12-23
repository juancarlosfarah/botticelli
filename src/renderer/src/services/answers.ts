// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only

/** The main process answers `{ error }` to a request that it refuses. */
export const checked = <T>(answer: T | { error: string }): T => {
  if (answer && typeof answer === 'object' && 'error' in answer) {
    throw new Error(String(answer.error));
  }
  return answer as T;
};

/** The same for an answer that is one entry: there has to be one. */
export const found = <T>(answer: T | null | { error: string }): T => {
  const entry = checked(answer);
  if (!entry) {
    throw new Error('Not found');
  }
  return entry;
};
