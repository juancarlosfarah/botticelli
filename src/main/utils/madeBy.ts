// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { FindOperator, In } from 'typeorm';

/**
 * The e-mail addresses of what a researcher finds in the lists: their own, and
 * none. What is older than the accounts has no address, and belongs to
 * whoever has the database.
 */
export const madeBy = (email: string): FindOperator<string> => In([email, '']);
