// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Outlet } from 'react-router-dom';
import { useNavigate } from 'react-router-dom';

import Box from '@mui/joy/Box';
import CssBaseline from '@mui/joy/CssBaseline';
import { CssVarsProvider, extendTheme } from '@mui/joy/styles';

import i18next from 'i18next';

import Header from './components/Header';
import Sidebar from './components/Sidebar';
import {
  selectCurrentUser,
  selectSessionLoggedIn,
} from './components/user/UsersSlice';

export default function JoyOrderDashboardTemplate(): ReactElement | null {
  const theme = extendTheme();
  const currentUser = useSelector(selectCurrentUser);
  const sessionLoggedIn = useSelector(selectSessionLoggedIn);
  const navigate = useNavigate();
  const [language, setLanguage] = useState('en');
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    if (currentUser && sessionLoggedIn) {
      setAuthReady(true);
    } else {
      setTimeout(() => navigate('/login'));
    }
  }, [currentUser, sessionLoggedIn]);

  useEffect(() => {
    if (window.languageChange?.language) {
      window.languageChange.language((value) => {
        setLanguage(value);
      });
    } else {
      console.warn('window.languageChange.language is undefined');
    }

    i18next.changeLanguage(language);
  }, [language]);

  if (!authReady) return null;

  return (
    <CssVarsProvider theme={theme} disableTransitionOnChange>
      <CssBaseline />
      <Box sx={{ display: 'flex', minHeight: '100dvh' }}>
        <Header />
        <Sidebar />
        <Box
          component="main"
          className="MainContent"
          sx={{
            px: {
              xs: 2,
              md: 6,
            },
            pt: {
              xs: 'calc(12px + var(--Header-height))',
              sm: 'calc(12px + var(--Header-height))',
              md: 3,
            },
            pb: {
              xs: 2,
              sm: 2,
              md: 3,
            },
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            minWidth: 0,
            height: '100dvh',
            gap: 1,
            overflowY: 'scroll',
          }}
        >
          <Outlet />
        </Box>
      </Box>
    </CssVarsProvider>
  );
}
