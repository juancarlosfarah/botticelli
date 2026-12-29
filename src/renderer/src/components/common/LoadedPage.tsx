// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement, ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch } from 'react-redux';

import { Alert, Typography } from '@mui/joy';

import { AnyAction, ThunkAction } from '@reduxjs/toolkit';

import { translateMessage } from '../../services/language';
import { AppDispatch, RootState } from '../../store';
import { useResearcher } from '../user/useResearcher';

type Loading = { unwrap(): Promise<unknown> };
type LoadedPageProps = {
  /** Loads what the page shows of a researcher's data. */
  load: (whose: {
    email: string;
  }) => ThunkAction<Loading, RootState, unknown, AnyAction>;
  children: ReactNode;
};

/**
 * A page that shows stored data, such as a list. They are loaded again each
 * time the page is opened; if that fails, the page says so, because an empty
 * one looks like lost data.
 */
export default function LoadedPage({
  load,
  children,
}: LoadedPageProps): ReactElement {
  const dispatch = useDispatch<AppDispatch>();
  const { t } = useTranslation();
  const email = useResearcher();
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    dispatch(load({ email }))
      .unwrap()
      .then(
        () => setProblem(null),
        (error) => setProblem(error.message),
      );
  }, [dispatch, load, email]);

  return (
    <div>
      {problem !== null && (
        <Alert color="danger" role="alert" sx={{ mb: 2 }}>
          <div>
            {t('This page could not be loaded. Open it again.')}
            <Typography level="body-xs">{translateMessage(problem)}</Typography>
          </div>
        </Alert>
      )}
      {children}
    </div>
  );
}
