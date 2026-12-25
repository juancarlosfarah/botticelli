// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ChangeEvent, ReactElement, SyntheticEvent } from 'react';
import { useTranslation } from 'react-i18next';

import {
  Autocomplete,
  Box,
  FormControl,
  FormHelperText,
  FormLabel,
  Input,
  Option,
  Select,
  Typography,
} from '@mui/joy';

import {
  DEFAULT_BASE_URLS,
  DEFAULT_MODELS,
  ModelParameters,
  ModelSettings,
  PROVIDER_KINDS,
  PROVIDER_LABELS,
  ProviderKind,
} from '@shared/llm/providers';

type ModelSettingsFieldsProps = {
  value: ModelSettings;
  /**
   * Changes the latest settings. `value` can be older: the list of providers
   * reports a choice a moment later, and the model may be filled in before the
   * next render.
   */
  onChange: (change: (current: ModelSettings) => ModelSettings) => void;
  /** Model IDs to suggest, e.g. from a connection test. */
  modelOptions?: string[];
  /** Show the optional sampling parameters (default: true). */
  showParameters?: boolean;
};

const parseNumber = (value: string): number | undefined => {
  if (value.trim() === '') {
    return undefined;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
};

/** The settings with another provider, its suggested model and base URL. */
export const withProvider = (
  settings: ModelSettings,
  provider: ProviderKind,
): ModelSettings => ({
  provider,
  model: DEFAULT_MODELS[provider],
  parameters: settings.parameters,
  baseUrl:
    provider === ProviderKind.OpenAICompatible
      ? settings.baseUrl || DEFAULT_BASE_URLS[provider]
      : null,
});

/** Provider, model and optional sampling parameters of a language model. */
export default function ModelSettingsFields({
  value,
  onChange,
  modelOptions = [],
  showParameters = true,
}: ModelSettingsFieldsProps): ReactElement {
  const { t } = useTranslation();
  const parameters = value.parameters ?? {};

  const setParameter = (name: keyof ModelParameters, raw: string): void =>
    onChange((current) => {
      const next: ModelParameters = { ...current.parameters };
      const number = parseNumber(raw);
      if (number === undefined) {
        delete next[name];
      } else {
        next[name] = number;
      }
      return { ...current, parameters: next };
    });

  return (
    <>
      <FormControl>
        <FormLabel>{t('Provider')}</FormLabel>
        <Select
          value={value.provider}
          onChange={(_: SyntheticEvent | null, provider: ProviderKind | null) =>
            provider && onChange((current) => withProvider(current, provider))
          }
        >
          {PROVIDER_KINDS.map((provider) => (
            <Option value={provider} key={provider}>
              {PROVIDER_LABELS[provider]}
            </Option>
          ))}
        </Select>
      </FormControl>

      {value.provider === ProviderKind.OpenAICompatible && (
        <FormControl>
          <FormLabel>{t('Base URL')}</FormLabel>
          <Input
            value={value.baseUrl ?? ''}
            placeholder={DEFAULT_BASE_URLS[ProviderKind.OpenAICompatible]}
            onChange={(event: ChangeEvent<HTMLInputElement>): void => {
              const baseUrl = event.target.value;
              onChange((current) => ({ ...current, baseUrl }));
            }}
          />
          <FormHelperText>
            {t(
              'The address of a server that implements the OpenAI Chat Completions API, e.g. http://localhost:11434/v1 for Ollama.',
            )}
          </FormHelperText>
        </FormControl>
      )}

      <FormControl>
        <FormLabel>{t('Model')}</FormLabel>
        <Autocomplete
          freeSolo
          options={modelOptions}
          inputValue={value.model}
          onInputChange={(_, model): void =>
            onChange((current) => ({ ...current, model }))
          }
          placeholder={DEFAULT_MODELS[value.provider] || 'llama3.1'}
        />
        <FormHelperText>
          {t(
            'The model ID as the provider names it. Use a dated snapshot (e.g. gpt-4o-2024-05-13) when a study must be reproducible.',
          )}
        </FormHelperText>
      </FormControl>

      {showParameters && (
        <Box>
          <Typography level="title-sm" sx={{ mt: 1 }}>
            {t('Parameters')}
          </Typography>
          <Typography level="body-sm">
            {t(
              "Optional. Leave a field empty to use the provider's default. Some recent models accept no sampling parameters.",
            )}
          </Typography>
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mt: 1 }}>
            <FormControl sx={{ flex: '1 1 10rem' }}>
              <FormLabel>{t('Temperature')}</FormLabel>
              <Input
                type="number"
                slotProps={{ input: { min: 0, max: 2, step: 0.1 } }}
                value={parameters.temperature ?? ''}
                onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                  setParameter('temperature', event.target.value)
                }
              />
            </FormControl>
            <FormControl sx={{ flex: '1 1 10rem' }}>
              <FormLabel>{t('Top P')}</FormLabel>
              <Input
                type="number"
                slotProps={{ input: { min: 0, max: 1, step: 0.05 } }}
                value={parameters.topP ?? ''}
                onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                  setParameter('topP', event.target.value)
                }
              />
            </FormControl>
            <FormControl sx={{ flex: '1 1 10rem' }}>
              <FormLabel>{t('Max tokens')}</FormLabel>
              <Input
                type="number"
                slotProps={{ input: { min: 1, step: 1 } }}
                value={parameters.maxTokens ?? ''}
                onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                  setParameter('maxTokens', event.target.value)
                }
              />
            </FormControl>
          </Box>
        </Box>
      )}
    </>
  );
}
