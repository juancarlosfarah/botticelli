// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useNavigate } from 'react-router-dom';

import {
  Alert,
  Box,
  Button,
  Card,
  LinearProgress,
  Switch,
  Typography,
} from '@mui/joy';

import { translateMessage } from '@renderer/services/language';
import {
  UpdatesStatusResponse,
  VoiceModelProgress,
  VoiceStatusResponse,
} from '@shared/interfaces/Setup';
import { PROVIDER_LABELS } from '@shared/llm/providers';

import { getProvidersStatus } from '../llm/llmApi';
import { UpdateStatusView } from './UpdateNotice';
import {
  checkForUpdates,
  downloadVoiceModel,
  getUpdatesStatus,
  getVoiceStatus,
  isFailure,
  onUpdatesChanged,
  onVoiceModelProgress,
  setAppPreferences,
} from './setupApi';

const megabytes = (bytes: number): number => Math.round(bytes / 1_000_000);

/**
 * First-run setup, also reachable from Settings: a language model, the
 * speech recognition model for voice input, and checking for updates.
 */
export default function SetUp(): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [providers, setProviders] = useState<string[] | null>(null);
  const [voice, setVoice] = useState<VoiceStatusResponse | null>(null);
  const [progress, setProgress] = useState<VoiceModelProgress | null>(null);
  const [voiceError, setVoiceError] = useState('');
  const [updates, setUpdates] = useState<UpdatesStatusResponse | null>(null);
  const [updatesError, setUpdatesError] = useState('');

  const refreshVoice = async (): Promise<void> => {
    const status = await getVoiceStatus();
    if (isFailure(status)) {
      setVoiceError(status.error);
      return;
    }
    setVoice(status);
    // it goes on while this page is closed: wait for the end of it, too
    if (status.downloading) await download(status.modelSize);
  };

  const download = async (total: number): Promise<void> => {
    setVoiceError('');
    setProgress({ received: 0, total });
    const result = await downloadVoiceModel();
    setProgress(null);
    if (!result.ok) setVoiceError(result.error);
    await refreshVoice();
  };

  useEffect(() => {
    void getProvidersStatus().then((status) =>
      setProviders(
        (status.providers ?? [])
          .filter((provider) => provider.saved)
          .map((provider) =>
            provider.baseUrl
              ? `${PROVIDER_LABELS[provider.provider]} (${provider.baseUrl})`
              : PROVIDER_LABELS[provider.provider],
          ),
      ),
    );
    void refreshVoice();
    void getUpdatesStatus().then((status) =>
      isFailure(status) ? setUpdatesError(status.error) : setUpdates(status),
    );
    const stopProgress = onVoiceModelProgress(setProgress);
    const stopUpdates = onUpdatesChanged(setUpdates);
    return (): void => {
      stopProgress();
      stopUpdates();
    };
  }, []);

  const handleCheckOnStart = async (
    checkForUpdates: boolean,
  ): Promise<void> => {
    setUpdatesError('');
    const next = await setAppPreferences({ checkForUpdates });
    if (isFailure(next)) setUpdatesError(next.error);
    else setUpdates(next);
  };

  const handleCheckNow = async (): Promise<void> => {
    setUpdatesError('');
    const next = await checkForUpdates();
    if (isFailure(next)) setUpdatesError(next.error);
    else setUpdates(next);
  };

  return (
    <Box
      sx={{ display: 'flex', flexDirection: 'column', gap: 2, maxWidth: 720 }}
    >
      <Typography level="h2">{t('Set up Botticelli')}</Typography>
      <Typography>
        {t(
          'Three things to check before your first study. You can come back to this page from Settings.',
        )}
      </Typography>

      <Card>
        <Typography level="title-lg">{t('1. A language model')}</Typography>
        <Typography>
          {t(
            'Interviewers need a language model provider to ask their questions.',
          )}
        </Typography>
        {providers === null ? null : providers.length > 0 ? (
          <Typography color="success">
            {t('A key is saved for: {{providers}}.', {
              providers: providers.join(', '),
            })}
          </Typography>
        ) : (
          <Typography color="warning">
            {t('No API key is saved yet.')}
          </Typography>
        )}
        <Box>
          <Button
            component={RouterLink}
            to="/settings/language-models/setup"
            variant={providers && providers.length > 0 ? 'outlined' : 'solid'}
          >
            {providers && providers.length > 0
              ? t('Change the language model')
              : t('Set up a language model')}
          </Button>
        </Box>
      </Card>

      <Card>
        <Typography level="title-lg">
          {t('2. Voice input (optional)')}
        </Typography>
        <Typography>
          {t(
            'Participants can speak instead of typing. Their recordings are transcribed on this computer with Whisper; no audio is sent anywhere.',
          )}
        </Typography>
        {voice && (!voice.ffmpeg || !voice.whisper) && (
          <Alert color="neutral">
            {t(
              'This copy of Botticelli does not include {{programs}}, so voice input is unavailable here. The installers include it.',
              {
                programs: [
                  ...(voice.ffmpeg ? [] : ['ffmpeg']),
                  ...(voice.whisper ? [] : ['whisper.cpp']),
                ].join(t(' and ')),
              },
            )}
          </Alert>
        )}
        {voice?.available && (
          <Typography color="success">{t('Voice input is ready.')}</Typography>
        )}
        {voice && voice.ffmpeg && voice.whisper && !voice.model && (
          <>
            <Typography>
              {t(
                'Voice input needs the Whisper speech recognition model ({{size}} MB), downloaded once from Hugging Face and checked against its checksum.',
                { size: megabytes(voice.modelSize) },
              )}
            </Typography>
            {progress ? (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <LinearProgress
                  determinate
                  value={Math.floor((100 * progress.received) / progress.total)}
                />
                <Typography level="body-sm">
                  {t('{{received}} of {{total}} MB', {
                    received: megabytes(progress.received),
                    total: megabytes(progress.total),
                  })}
                </Typography>
              </Box>
            ) : (
              <Box>
                <Button
                  variant="outlined"
                  onClick={() => download(voice.modelSize)}
                >
                  {t('Download the model')}
                </Button>
              </Box>
            )}
          </>
        )}
        {voiceError && (
          <Alert color="danger" role="status">
            {translateMessage(voiceError)}
          </Alert>
        )}
      </Card>

      <Card>
        <Typography level="title-lg">{t('3. Updates')}</Typography>
        {updates?.mode === 'unavailable' ? (
          <Typography>
            {t(
              'Installed copies of Botticelli can check GitHub for new versions. This copy runs from the source code, so it does not.',
            )}
          </Typography>
        ) : (
          updates && (
            <>
              <Typography
                component="label"
                startDecorator={
                  <Switch
                    checked={updates.checkForUpdates}
                    onChange={(event): void => {
                      void handleCheckOnStart(event.target.checked);
                    }}
                  />
                }
              >
                {t('Check for updates when Botticelli starts')}
              </Typography>
              <Typography level="body-sm">
                {t(
                  'Botticelli asks GitHub for the latest release and tells you on the home page. Nothing is downloaded until you choose to, and participants never see the notice.',
                )}
              </Typography>
              <UpdateStatusView status={updates} onChange={setUpdates} />
              <Box>
                <Button variant="outlined" onClick={handleCheckNow}>
                  {t('Check now')}
                </Button>
              </Box>
            </>
          )
        )}
        {updatesError && (
          <Alert color="danger" role="status">
            {translateMessage(updatesError)}
          </Alert>
        )}
      </Card>

      <Box>
        <Button onClick={(): void => navigate('/')}>{t('Done')}</Button>
      </Box>
    </Box>
  );
}
