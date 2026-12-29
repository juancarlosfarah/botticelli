// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ChangeEvent, ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';

import {
  Alert,
  Box,
  Button,
  FormControl,
  FormHelperText,
  FormLabel,
  Input,
  Typography,
} from '@mui/joy';

import { translateMessage } from '@renderer/services/language';
import { AppDispatch } from '@renderer/store';
import {
  ModelSettings,
  ProviderKind,
  isProviderKind,
  requiresApiKey,
} from '@shared/llm/providers';

import { useGoOn } from '../../utils/useGoOn';
import { editSetting, selectDefaultModel } from '../settings/SettingsSlice';
import { useResearcher } from '../user/useResearcher';
import ModelSettingsFields, { withProvider } from './ModelSettingsFields';
import { saveCredential, testConnection } from './llmApi';

type Status =
  | { kind: 'idle' }
  | { kind: 'busy'; message: string }
  | { kind: 'success'; message: string }
  | { kind: 'error'; message: string };

/** Starts from the provider in the link, else the user's default model. */
const initialSettings = (
  provider: string | null,
  baseUrl: string | null,
  fallback: ModelSettings | null,
): ModelSettings => {
  const start: ModelSettings =
    fallback ??
    withProvider(
      { provider: ProviderKind.OpenAI, model: '' },
      ProviderKind.OpenAI,
    );
  const settings =
    isProviderKind(provider) && provider !== start.provider
      ? withProvider(start, provider)
      : start;
  return baseUrl ? { ...settings, baseUrl } : settings;
};

/**
 * First-run setup and later changes: choose a provider, paste a key, test
 * the connection and save. The key is encrypted by the main process and is
 * never shown again.
 */
export default function SetUpLanguageModel(): ReactElement {
  // start afresh when a link opens the page for another provider
  const { search } = useLocation();
  return <SetUpLanguageModelForm key={search} />;
}

function SetUpLanguageModelForm(): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const goOn = useGoOn();
  const dispatch = useDispatch<AppDispatch>();
  const [searchParams] = useSearchParams();
  const currentUser = useResearcher();
  const defaultModel = useSelector(selectDefaultModel);

  const [settings, setSettings] = useState<ModelSettings>(() =>
    initialSettings(
      searchParams.get('provider'),
      searchParams.get('baseUrl'),
      defaultModel,
    ),
  );
  const [apiKey, setApiKey] = useState('');
  const [models, setModels] = useState<string[]>([]);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  const keyRequired = requiresApiKey(settings.provider);
  const target = {
    provider: settings.provider,
    baseUrl: settings.baseUrl ?? undefined,
  };

  const handleTest = async (): Promise<void> => {
    setStatus({ kind: 'busy', message: t('Testing the connection…') });
    const response = await testConnection({
      ...target,
      apiKey: apiKey.trim() || undefined,
    });
    if (response.ok) {
      setModels(response.models);
      setStatus({
        kind: 'success',
        message: t('Connected. {{count}} models available.', {
          count: response.models.length,
        }),
      });
    } else {
      setStatus({ kind: 'error', message: translateMessage(response.error) });
    }
  };

  const handleSave = async (): Promise<void> => {
    if (apiKey.trim()) {
      setStatus({ kind: 'busy', message: t('Saving…') });
      const saved = await saveCredential({ ...target, apiKey });
      if (!saved.ok) {
        setStatus({ kind: 'error', message: translateMessage(saved.error) });
        return;
      }
      setApiKey('');
    }
    try {
      await dispatch(
        editSetting({ email: currentUser, defaultModel: settings }),
      ).unwrap();
      goOn('/settings/language-models');
    } catch (error) {
      setStatus({
        kind: 'error',
        message: translateMessage((error as Error).message),
      });
    }
  };

  return (
    <Box
      sx={{ display: 'flex', flexDirection: 'column', gap: 2, maxWidth: 720 }}
    >
      <Typography level="h2">{t('Set up a language model')}</Typography>
      <Typography>
        {t(
          'Botticelli sends the prompts of each interview to a language model provider of your choice. Your API key is encrypted with your operating system’s secure storage, is sent only to that provider, and is never included in exports or logs.',
        )}
      </Typography>

      <ModelSettingsFields
        value={settings}
        onChange={(change): void => {
          setSettings(change);
          if (change(settings).provider !== settings.provider) {
            setModels([]);
            setStatus({ kind: 'idle' });
          }
        }}
        modelOptions={models}
        showParameters={false}
      />

      <FormControl>
        <FormLabel>{t('API key')}</FormLabel>
        <Input
          type="password"
          autoComplete="off"
          value={apiKey}
          placeholder={
            keyRequired ? '' : t('Optional for servers that need no key')
          }
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setApiKey(event.target.value)
          }
        />
        <FormHelperText>
          {t(
            'Leave empty to keep the key already saved for this provider. Saved keys are never shown again.',
          )}
        </FormHelperText>
      </FormControl>

      {status.kind !== 'idle' && (
        <Alert
          color={
            status.kind === 'error'
              ? 'danger'
              : status.kind === 'success'
                ? 'success'
                : 'neutral'
          }
          role="status"
        >
          {status.message}
        </Alert>
      )}

      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        <Button
          variant="outlined"
          onClick={handleTest}
          loading={status.kind === 'busy'}
        >
          {t('Test connection')}
        </Button>
        <Button onClick={handleSave} disabled={!settings.model.trim()}>
          {t('Save')}
        </Button>
        <Button variant="plain" color="neutral" onClick={() => navigate(-1)}>
          {t('Not now')}
        </Button>
      </Box>
    </Box>
  );
}
