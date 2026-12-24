// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { useSelector } from 'react-redux';

import { selectCurrentUser } from './UsersSlice';

/**
 * The e-mail address of the researcher who has signed in. Every page inside App
 * has one, because App shows none of them before that.
 */
export const useResearcher = (): string =>
  useSelector(selectCurrentUser) as string;
