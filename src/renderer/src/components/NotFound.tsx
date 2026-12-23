// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router-dom';

import { Link, Typography } from '@mui/joy';

/** What the app shows at an address that it does not have. */
export default function NotFound(): ReactElement {
  const { t } = useTranslation();

  return (
    <>
      <Typography level="h2">{t('Page Not Found')}</Typography>
      <Link component={RouterLink} to="/home">
        {t('Go to the home page')}
      </Link>
    </>
  );
}
