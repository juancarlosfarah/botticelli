// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Alert, Box, Button, LinearProgress, Typography } from '@mui/joy';

import { translateMessage } from '@renderer/services/language';
import { UpdatesStatusResponse } from '@shared/interfaces/Setup';

import {
  getUpdate,
  getUpdatesStatus,
  installUpdate,
  isFailure,
  onUpdatesChanged,
} from './setupApi';

/** What is known about a new version, with the button that comes next. */
export function UpdateStatusView({
  status,
  onChange,
}: {
  status: UpdatesStatusResponse;
  onChange: (status: UpdatesStatusResponse) => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const [error, setError] = useState('');
  const { state, mode } = status;

  const handleGet = async (): Promise<void> => {
    setError('');
    const next = await getUpdate();
    if (isFailure(next)) setError(next.error);
    else onChange(next);
  };

  const handleInstall = async (): Promise<void> => {
    setError('');
    const result = await installUpdate();
    if (!result.ok) setError(result.error);
  };

  switch (state.status) {
    case 'checking':
      return (
        <Typography level="body-sm">{t('Checking for updates…')}</Typography>
      );
    case 'none':
      return (
        <Typography level="body-sm">
          {t('Botticelli {{version}} is the latest version.', {
            version: status.currentVersion,
          })}
        </Typography>
      );
    case 'error':
      return (
        <Alert color="warning" role="status">
          {t('Could not check for updates: {{message}}', {
            message: translateMessage(state.message),
          })}
        </Alert>
      );
    case 'available':
      return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Typography>
            {t('Botticelli {{version}} is available. You have {{current}}.', {
              version: state.version,
              current: status.currentVersion,
            })}
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button onClick={handleGet}>
              {mode === 'install'
                ? t('Download the update')
                : t('Open the download page')}
            </Button>
            {mode === 'install' && (
              <Button
                variant="plain"
                onClick={(): void => {
                  window.open(state.releasePage, '_blank');
                }}
              >
                {t('What is new')}
              </Button>
            )}
          </Box>
          {error && <Alert color="danger">{translateMessage(error)}</Alert>}
        </Box>
      );
    case 'downloading':
      return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Typography>
            {t('Downloading Botticelli {{version}}…', {
              version: state.version,
            })}
          </Typography>
          <LinearProgress determinate value={state.percent} />
        </Box>
      );
    case 'downloaded':
      return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Typography>
            {t(
              'Botticelli {{version}} is ready. It is installed when you restart, or the next time you quit.',
              { version: state.version },
            )}
          </Typography>
          <Box>
            <Button onClick={handleInstall}>{t('Restart and install')}</Button>
          </Box>
          {error && <Alert color="danger">{translateMessage(error)}</Alert>}
        </Box>
      );
    default:
      return null;
  }
}

/**
 * A notice on the researcher's home page when a new version is available.
 * Participants never see it: their interview screens have no notices.
 */
export default function UpdateNotice(): ReactElement | null {
  const [status, setStatus] = useState<UpdatesStatusResponse | null>(null);

  useEffect(() => {
    let active = true;
    void getUpdatesStatus().then((next) => {
      if (active && !isFailure(next)) setStatus(next);
    });
    const stop = onUpdatesChanged(setStatus);
    return (): void => {
      active = false;
      stop();
    };
  }, []);

  if (
    !status ||
    !['available', 'downloading', 'downloaded'].includes(status.state.status)
  ) {
    return null;
  }
  return (
    <Alert color="primary" variant="soft" sx={{ maxWidth: 640, width: '100%' }}>
      <Box sx={{ width: '100%' }}>
        <UpdateStatusView status={status} onChange={setStatus} />
      </Box>
    </Alert>
  );
}
