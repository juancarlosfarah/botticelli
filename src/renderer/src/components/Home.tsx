// SPDX-FileCopyrightText: 2025 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { Link as RouterLink, useNavigate } from 'react-router-dom';

import { Alert, Box, Button, Typography } from '@mui/joy';

import { getProvidersStatus } from './llm/llmApi';
import UpdateNotice from './setup/UpdateNotice';
import { selectCurrentUser } from './user/UsersSlice';

// first run: after signing in, open the setup page once if no language model
// key is saved yet
const SETUP_PROMPTED_KEY = 'botticelli.languageModelSetupPrompted';

export default function Home(): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const currentUser = useSelector(selectCurrentUser);
  const [needsSetup, setNeedsSetup] = useState(false);

  useEffect(() => {
    if (!currentUser) {
      return;
    }
    let active = true;
    getProvidersStatus()
      .then((status) => {
        if (!active) return;
        const anySaved = (status.providers ?? []).some((p) => p.saved);
        setNeedsSetup(!anySaved);
        if (!anySaved && !localStorage.getItem(SETUP_PROMPTED_KEY)) {
          localStorage.setItem(SETUP_PROMPTED_KEY, new Date().toISOString());
          navigate('/setup');
        }
      })
      .catch(() => undefined);
    return (): void => {
      active = false;
    };
  }, [currentUser]);

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        textAlign: 'center',
        alignItems: 'center',
        gap: 2,
      }}
    >
      <Typography level="h1" sx={{ mb: 2 }}>
        {t('Welcome to Botticelli')}
      </Typography>
      <UpdateNotice />
      {needsSetup && (
        <Alert
          color="primary"
          sx={{ maxWidth: 640 }}
          endDecorator={
            <Button component={RouterLink} to="/settings/language-models/setup">
              {t('Set up a language model')}
            </Button>
          }
        >
          {t(
            'No API key is saved yet. Interviewers need a language model provider to ask questions.',
          )}
        </Alert>
      )}
    </Box>
  );
}
