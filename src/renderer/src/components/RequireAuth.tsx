// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';

import { Box, Button, Typography } from '@mui/joy';

import { selectCurrentUser } from '../components/user/UsersSlice';

interface RequireAuthProps {
  children: ReactElement;
}

export default function RequireAuth({
  children,
}: RequireAuthProps): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const email = useSelector(selectCurrentUser);

  if (!email) {
    return (
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '80vh',
          textAlign: 'center',
          padding: '2rem',
        }}
      >
        <Typography level="h3" color="danger" sx={{ mb: 2 }}>
          {t('You must be logged in to view this page.')}
        </Typography>
        <Button
          color="primary"
          variant="solid"
          onClick={() => navigate('/login')}
        >
          {t('Login')}
        </Button>
      </Box>
    );
  }

  return children;
}
