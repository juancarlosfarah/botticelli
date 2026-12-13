// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Returns a copy of `values` without the keys whose value is undefined, so
 * that a partial update only touches the fields that were sent.
 */
export function definedOnly<T extends Record<string, unknown>>(
  values: T,
): Partial<T> {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}
