// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { Alert, Box, Button, Table, Typography } from '@mui/joy';

import { translateMessage } from '@renderer/services/language';
import { ProviderStatus } from '@shared/interfaces/Llm';
import { PROVIDER_LABELS, requiresApiKey } from '@shared/llm/providers';

import { deleteCredential, getProvidersStatus } from './llmApi';

const setupLink = (status: ProviderStatus): string => {
  const query = new URLSearchParams({ provider: status.provider });
  if (status.baseUrl) {
    query.set('baseUrl', status.baseUrl);
  }
  return `/settings/language-models/setup?${query.toString()}`;
};

/** Which providers have a saved API key, with actions to add or remove keys. */
export default function LanguageModelProviders(): ReactElement {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [secureStorage, setSecureStorage] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = async (): Promise<void> => {
    const response = await getProvidersStatus();
    setProviders(response.providers ?? []);
    setSecureStorage(response.secureStorageAvailable);
    setError(response.error ?? null);
  };

  useEffect(() => {
    refresh();
  }, []);

  const handleRemove = async (status: ProviderStatus): Promise<void> => {
    const label = PROVIDER_LABELS[status.provider];
    if (
      !window.confirm(t('Remove the saved API key for {{label}}?', { label }))
    ) {
      return;
    }
    const response = await deleteCredential({
      provider: status.provider,
      baseUrl: status.baseUrl,
    });
    await refresh();
    // last, because the list has nothing to say about it
    if (!response.ok) {
      setError(response.error);
    }
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Button
        color="neutral"
        onClick={() => navigate('/settings')}
        sx={{ alignSelf: 'start' }}
      >
        {t('Back')}
      </Button>
      <Typography level="h2">{t('Language model providers')}</Typography>
      <Typography>
        {t(
          'API keys are encrypted with your operating system’s secure storage and kept on this computer. Each Interviewer and Evaluator chooses its own provider and model.',
        )}
      </Typography>
      {!secureStorage && (
        <Alert color="warning">
          {t(
            'Secure storage is not available on this system, so API keys cannot be saved. On Linux, install and unlock a keyring (e.g. GNOME Keyring or KWallet).',
          )}
        </Alert>
      )}
      {error && <Alert color="danger">{translateMessage(error)}</Alert>}
      <Table aria-label={t('Language model providers')}>
        <thead>
          <tr>
            <th>{t('Provider')}</th>
            <th>{t('API key')}</th>
            <th aria-label={t('Actions')} />
          </tr>
        </thead>
        <tbody>
          {providers.map((status) => (
            <tr key={status.credentialId}>
              <td>
                {PROVIDER_LABELS[status.provider]}
                {status.baseUrl && (
                  <Typography level="body-xs">{status.baseUrl}</Typography>
                )}
              </td>
              <td>
                {status.saved
                  ? t('Saved {{date}}', {
                      date: new Date(
                        status.updatedAt as string,
                      ).toLocaleDateString(
                        // the day comes first, as in French
                        i18n.language === 'en' ? 'en-GB' : i18n.language,
                      ),
                    })
                  : requiresApiKey(status.provider)
                    ? t('Not saved')
                    : t('Not needed for most local servers')}
              </td>
              <td>
                <Box sx={{ display: 'flex', gap: 1, justifyContent: 'end' }}>
                  <Button size="sm" onClick={() => navigate(setupLink(status))}>
                    {status.saved ? t('Replace key') : t('Set up')}
                  </Button>
                  {status.saved && (
                    <Button
                      size="sm"
                      color="danger"
                      variant="soft"
                      onClick={() => handleRemove(status)}
                    >
                      {t('Remove key')}
                    </Button>
                  )}
                </Box>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Button
        sx={{ alignSelf: 'start' }}
        onClick={() => navigate('/settings/language-models/setup')}
      >
        {t('Set up a language model')}
      </Button>
    </Box>
  );
}
