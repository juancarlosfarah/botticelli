// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement, useEffect, useState } from 'react';

import DarkModeRoundedIcon from '@mui/icons-material/DarkModeRounded';
import LightModeIcon from '@mui/icons-material/LightMode';
import IconButton from '@mui/joy/IconButton';
import { useColorScheme } from '@mui/joy/styles';

/** Switches between light and dark colors. */
export default function ColorSchemeToggle(): ReactElement {
  const { mode, setMode } = useColorScheme();
  // the colors in use are known only once the page is there
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const isLight = mode === 'light';
  return (
    <IconButton
      id="toggle-mode"
      size="sm"
      variant="outlined"
      color="neutral"
      disabled={!mounted}
      onClick={() => setMode(isLight ? 'dark' : 'light')}
      sx={{ ml: 'auto' }}
    >
      {mounted && (isLight ? <DarkModeRoundedIcon /> : <LightModeIcon />)}
    </IconButton>
  );
}
