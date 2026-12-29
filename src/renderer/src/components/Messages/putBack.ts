// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { useRef } from 'react';
import { flushSync } from 'react-dom';

/**
 * Puts back what a participant has sent if it could not be stored. Of several
 * replies, the last one goes first: each lands before those that followed it,
 * and all of them before what has been written since.
 */
export function usePutBack(): (
  saving: Promise<unknown>,
  putBack: () => void,
) => void {
  const sent = useRef<Promise<void>[]>([]);
  return (saving, putBack) => {
    const nth = sent.current.length;
    const settled = saving.then(
      () => undefined,
      async () => {
        await Promise.all(sent.current.slice(nth + 1));
        // shown at once: a key that is pressed before that would undo it
        flushSync(putBack);
      },
    );
    sent.current.push(settled);
  };
}
