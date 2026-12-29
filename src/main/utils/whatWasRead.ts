// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { instanceToPlain } from 'class-transformer';

/**
 * An entry as the interface gets it, without the fields that were not read,
 * such as its lists. They would be there as `undefined`, and take the place of
 * what the interface already has.
 */
export const whatWasRead = (entry: object | null): Record<string, unknown> =>
  instanceToPlain(entry, { exposeUnsetFields: false });
