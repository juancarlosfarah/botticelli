// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { MutableRefObject, useEffect, useRef } from 'react';

const useAutoFocus = (): MutableRefObject<HTMLElement | null> => {
  const inputRef: MutableRefObject<HTMLElement | null> = useRef(null);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.focus();
    }
  }, []);

  return inputRef;
};

export default useAutoFocus;
