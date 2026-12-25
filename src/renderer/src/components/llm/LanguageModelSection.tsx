// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { Link as RouterLink } from 'react-router-dom';

import { Alert, Box, Button, Typography } from '@mui/joy';

import {
  LEGACY_MODEL_SETTINGS,
  ModelSettings,
  PROVIDER_LABELS,
  ProviderKind,
  credentialIdFor,
  describeModelSettings,
  requiresApiKey,
  resolveModelSettings,
} from '@shared/llm/providers';

import { selectDefaultModel } from '../settings/SettingsSlice';
import ModelSettingsFields from './ModelSettingsFields';
import { getProvidersStatus } from './llmApi';

/** The model a new Interviewer or Evaluator starts with. */
export const useStartingModelSettings = (): ModelSettings => {
  const defaultModel = useSelector(selectDefaultModel);
  return defaultModel ?? { ...LEGACY_MODEL_SETTINGS };
};

/** The settings stored with an agent, completed with defaults. */
export const modelSettingsOf = (
  agent:
    | {
        provider?: string | null;
        model?: string | null;
        parameters?: unknown;
        baseUrl?: string | null;
      }
    | undefined,
): ModelSettings => {
  try {
    return resolveModelSettings(agent ?? null);
  } catch {
    return { ...LEGACY_MODEL_SETTINGS };
  }
};

const savedKeyFor = (settings: ModelSettings, saved: Set<string>): boolean => {
  try {
    return saved.has(credentialIdFor(settings.provider, settings.baseUrl));
  } catch {
    // an invalid base URL is reported when saving
    return true;
  }
};

type LanguageModelSectionProps = {
  value: ModelSettings;
  onChange: (change: (current: ModelSettings) => ModelSettings) => void;
};

/** Language model of an Interviewer or Evaluator, for forms. */
export default function LanguageModelSection({
  value,
  onChange,
}: LanguageModelSectionProps): ReactElement {
  const { t } = useTranslation();
  const [saved, setSaved] = useState<Set<string> | null>(null);

  useEffect(() => {
    getProvidersStatus()
      .then((status) =>
        setSaved(
          new Set(
            (status.providers ?? [])
              .filter((provider) => provider.saved)
              .map((provider) => provider.credentialId),
          ),
        ),
      )
      .catch(() => setSaved(null));
  }, []);

  const missingKey =
    saved !== null &&
    requiresApiKey(value.provider) &&
    !savedKeyFor(value, saved);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mt: 2 }}>
      <Typography level="title-lg">{t('Language model')}</Typography>
      <Typography level="body-sm">
        {t(
          'The provider and model that generate this agent’s messages. They are recorded with every generated message.',
        )}
      </Typography>
      <ModelSettingsFields value={value} onChange={onChange} />
      {missingKey && (
        <Alert
          color="warning"
          endDecorator={
            <Button
              size="sm"
              variant="soft"
              component={RouterLink}
              to={`/settings/language-models/setup?provider=${value.provider}`}
            >
              {t('Set up')}
            </Button>
          }
        >
          {t('No API key is saved for {{provider}}.', {
            provider: PROVIDER_LABELS[value.provider as ProviderKind],
          })}
        </Alert>
      )}
    </Box>
  );
}

/** Read-only summary of an agent's language model, for detail pages. */
export function LanguageModelSummary({
  agent,
}: {
  agent: Parameters<typeof modelSettingsOf>[0];
}): ReactElement {
  const { t } = useTranslation();
  const settings = modelSettingsOf(agent);
  const parameters = Object.entries(settings.parameters ?? {});
  return (
    <>
      <Typography sx={{ mt: 1 }} level="title-md">
        {t('Language model')}
      </Typography>
      <Typography>{describeModelSettings(settings)}</Typography>
      {!agent?.provider && (
        <Typography level="body-sm">
          {t(
            'Not chosen: uses OpenAI, as agents did before providers could be chosen.',
          )}
        </Typography>
      )}
      {parameters.length > 0 && (
        <Typography level="body-sm">
          {parameters.map(([name, value]) => `${name}: ${value}`).join(' · ')}
        </Typography>
      )}
    </>
  );
}
