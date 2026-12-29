// SPDX-FileCopyrightText: 2024 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { MouseEvent, ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch } from 'react-redux';

import CheckIcon from '@mui/icons-material/CheckRounded';
import DeleteForeverRoundedIcon from '@mui/icons-material/DeleteForeverRounded';
import MicRoundedIcon from '@mui/icons-material/MicRounded';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import StopCircleRoundedIcon from '@mui/icons-material/StopCircleRounded';
import { Stack } from '@mui/joy';
import Alert from '@mui/joy/Alert';
import Box from '@mui/joy/Box';
import Button from '@mui/joy/Button';
import IconButton from '@mui/joy/IconButton';
import List from '@mui/joy/List';
import { Typography } from '@mui/material';
import Divider from '@mui/material/Divider';
import Skeleton from '@mui/material/Skeleton';

import InputType from '@shared/enums/InputType';
import log from 'electron-log/renderer';

import { AppDispatch } from '../../store';
import { dismissExchange } from '../exchange/ExchangesSlice';
import {
  type Recording,
  deleteRecording,
  sendRecordings,
  storeRecording,
  transcribe,
} from './recordings';
import { useMicrophone } from './useMicrophone';

export type VoiceInputProps = {
  exchangeId: string;
  interactionId: string;
  participantId: string;
  inputType: InputType;
  completed: boolean;
};

export default function VoiceInput({
  exchangeId,
  interactionId,
  participantId,
  completed,
  inputType,
}: VoiceInputProps): ReactElement {
  const { t } = useTranslation();
  const dispatch = useDispatch<AppDispatch>();
  // those that wait to be sent
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [isSending, setIsSending] = useState(false);
  // what went wrong, told to the participant
  const [problem, setProblem] = useState<string | null>(null);

  const microphone = useMicrophone({
    onRecorded: async (blob) => {
      try {
        const recording = await storeRecording(exchangeId, blob);
        setRecordings((others) => [...others, recording]);
      } catch (error) {
        log.error('a recording could not be stored:', error);
        setProblem(t('Your recording could not be stored. Record it again.'));
      }
    },
    onRefused: (reason) => {
      log.error('the microphone could not be used:', reason);
      setProblem(
        t(
          'The microphone could not be used. Ask the person running the study for help.',
        ),
      );
    },
  });

  const handleRecord = ({ detail }: MouseEvent): void => {
    // the second click of a double click would end the recording at once
    if (detail > 1) return;
    setProblem(null);
    microphone.toggle();
  };

  const handleDelete = (recording: Recording): void => {
    setRecordings(recordings.filter(({ id }) => id !== recording.id));
    // if this fails, the main process has written the reason into the log
    deleteRecording(recording).catch(() => undefined);
  };

  const handleSend = async (): Promise<void> => {
    setProblem(null);
    setIsSending(true);
    // the recordings stay if something fails, so that they can be sent again
    let failure = t(
      'Your recording could not be turned into text. Send it again, or record it again.',
    );
    try {
      const texts: string[] = [];
      for (const recording of recordings) {
        const text = await transcribe(recording, { exchangeId, participantId });
        texts.push(text || '[empty transcription]');
      }
      failure = t('Your message could not be sent. Send it again.');
      await dispatch(
        sendRecordings(recordings, {
          interactionId,
          exchangeId,
          inputType,
          content: texts.join(' '),
          evaluate: true,
          sender: { id: participantId, type: 'user' },
        }),
      );
      // what has been recorded since then waits for the next reply
      setRecordings((all) => all.filter((one) => !recordings.includes(one)));
    } catch (error) {
      log.error('a reply by voice was not sent:', error);
      setProblem(failure);
    }
    setIsSending(false);
  };

  const handleDismiss = (): void => {
    dispatch(dismissExchange(exchangeId));
  };

  const hint = (): string => {
    if (isSending) return t('Wait a few seconds');
    if (!recordings.length) return t('Record some messages');
    return recordings.length === 1
      ? t('Send 1 message')
      : t('Send {{count}} messages', { count: recordings.length });
  };

  return (
    <Box sx={{ px: 2, pb: 3 }}>
      {problem && (
        <Alert variant="soft" color="danger" role="alert" sx={{ mb: 1 }}>
          {problem}
        </Alert>
      )}
      <Box sx={{ border: 2, borderColor: 'divider', borderRadius: 'md', p: 1 }}>
        <Stack
          direction="row"
          spacing={2}
          justifyContent="space-evenly"
          alignItems="center"
          divider={<Divider orientation="vertical" flexItem />}
          sx={{ width: '100%', height: '100%' }}
        >
          {/* Mic recording */}
          <Stack
            direction="column"
            justifyContent="space-evenly"
            alignItems="center"
            spacing={1}
            sx={{ width: '25%', height: '100%' }}
          >
            <Typography variant="body1" align="center" gutterBottom>
              {microphone.isRecording
                ? t('Recording: {{seconds}}s', { seconds: microphone.seconds })
                : t('Click to record')}
            </Typography>

            <IconButton
              variant="solid"
              color={microphone.isRecording ? 'danger' : 'primary'}
              aria-label={t('recording')}
              onClick={handleRecord}
            >
              {microphone.isRecording ? (
                <StopCircleRoundedIcon />
              ) : (
                <MicRoundedIcon />
              )}
            </IconButton>

            <Typography variant="caption" align="center" gutterBottom>
              {t('(max 30s)')}
            </Typography>
          </Stack>

          {/* the recordings */}
          <Box
            sx={{
              flexGrow: 1,
              overflowX: 'auto',
              maxHeight: '100px',
              overflowY: 'auto',
              width: '50%',
            }}
          >
            <List>
              {isSending ? (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <div>{recordings.length + 1}</div>
                  <Skeleton
                    variant="rounded"
                    animation="wave"
                    width={298}
                    height={40}
                  />
                  <Skeleton variant="rounded" width={35} height={35} />
                </Box>
              ) : (
                recordings.map((recording, index) => (
                  <Box
                    key={recording.id}
                    sx={{ display: 'flex', alignItems: 'center', gap: 2 }}
                  >
                    <div>{index + 1}</div>
                    <audio controls src={recording.url} />
                    <Button
                      size="sm"
                      variant="outlined"
                      color="danger"
                      onClick={() => handleDelete(recording)}
                    >
                      <DeleteForeverRoundedIcon />
                    </Button>
                  </Box>
                ))
              )}
            </List>
          </Box>

          {/* send button */}
          <Stack
            direction="column"
            justifyContent="space-evenly"
            alignItems="center"
            spacing={1}
            sx={{ width: '25%', height: '100%' }}
          >
            {completed ? (
              <>
                <Typography variant="body1" align="center" gutterBottom>
                  {t('Click `Done` to end this exchange...')}
                </Typography>
                <Button
                  size="sm"
                  color="success"
                  endDecorator={<CheckIcon />}
                  sx={{ alignSelf: 'center', borderRadius: 'sm' }}
                  onClick={handleDismiss}
                >
                  {t('Done')}
                </Button>
                <Typography variant="caption" align="center" gutterBottom>
                  {t('... or continue the conversation')}
                </Typography>
              </>
            ) : (
              <br />
            )}
            <IconButton
              variant="solid"
              aria-label={t('send')}
              color="success"
              disabled={
                !recordings.length || isSending || microphone.isRecording
              }
              onClick={handleSend}
            >
              <SendRoundedIcon />
            </IconButton>
            {!completed && (
              <Typography variant="caption" align="center" gutterBottom>
                {hint()}
              </Typography>
            )}
          </Stack>
        </Stack>
      </Box>
    </Box>
  );
}
