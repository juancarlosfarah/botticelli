// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef } from 'react';
import { type NavigateOptions, useNavigate } from 'react-router-dom';

/**
 * Opens the page that comes next once something is done. If somebody has gone
 * to another page in the meantime, it leaves them there.
 */
export function useGoOn(): (to: string, options?: NavigateOptions) => void {
  const navigate = useNavigate();
  const isShown = useRef(false);
  useEffect(() => {
    isShown.current = true;
    return (): void => {
      isShown.current = false;
    };
  }, []);
  return (to, options) => {
    if (isShown.current) navigate(to, options);
  };
}
