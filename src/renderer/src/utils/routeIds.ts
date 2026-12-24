// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { useParams } from 'react-router-dom';

/**
 * The ids in the address of a page. They are there: without them, the address
 * would not have led to this page.
 */
export const useRouteIds = <Name extends string>(): Record<Name, string> =>
  useParams() as Record<Name, string>;
