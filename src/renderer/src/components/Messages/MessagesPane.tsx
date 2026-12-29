// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import * as React from 'react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';

import CheckIcon from '@mui/icons-material/CheckRounded';
import Alert from '@mui/joy/Alert';
import Box from '@mui/joy/Box';
import Button from '@mui/joy/Button';
import Sheet from '@mui/joy/Sheet';
import Stack from '@mui/joy/Stack';
import Typography from '@mui/joy/Typography';

import { MESSAGES_CHANGED_CHANNEL } from '@shared/channels';
import InputType from '@shared/enums/InputType';
import { MessagesChanged } from '@shared/interfaces/Message';
import { msUntilTimeTrigger, reachedHardLimit } from '@shared/quiet/triggers';

import robot from '../../assets/robot.png';
import { translateMessage } from '../../services/language';
import { AppDispatch, RootState } from '../../store';
import AvatarWithStatus from '../Avatars/AvatarWithStatus';
import Markdown from '../common/Markdown';
import {
  checkExchangeTriggers,
  dismissExchange,
  fetchExchange,
  selectExchangeById,
  startExchange,
} from '../exchange/ExchangesSlice';
import MessageLoader from '../layout/MessageLoader';
import ChatBubble from './ChatBubble';
import MessageInput from './MessageInput';
import {
  type Problem,
  fetchMessages,
  generateResponse,
  messagesChanged,
  selectMessages,
} from './MessagesSlice';

type MessagesPaneProps = {
  exchangeId: string;
  participantId: string;
  interactionId: string;
  readOnly?: boolean;
};

export default function MessagesPane({
  exchangeId,
  interactionId,
  participantId,
  readOnly,
}: MessagesPaneProps): React.ReactElement {
  // the Exchanges whose messages are being loaded, saved or answered
  const status = useSelector((state: RootState) => state.messages.status);
  const lastProblem = useSelector(
    (state: RootState): Problem | undefined =>
      state.messages.problems[exchangeId],
  );

  const dispatch = useDispatch<AppDispatch>();
  const messages = useSelector(selectMessages);
  const exchange = useSelector((state) =>
    selectExchangeById(state, exchangeId),
  );

  const { t } = useTranslation();

  useEffect(() => {
    dispatch(fetchExchange({ id: exchangeId }));
    dispatch(fetchMessages({ exchangeId }));
  }, [exchangeId]);
  useEffect(
    () =>
      window.electron.ipcRenderer.on(MESSAGES_CHANGED_CHANNEL, (changed) => {
        dispatch(messagesChanged(changed as MessagesChanged));
      }),
    [],
  );
  useEffect((): void => {
    // do not start if this is readonly
    if (!readOnly && exchange && !exchange.started) {
      dispatch(startExchange(exchangeId));
    }
  }, [exchange]);

  // we calculate the number of user messages to
  // calculate whether we have reached the hard limit
  const numUserMessages = messages.filter(
    (message) => message?.sender?.id === participantId,
  ).length;

  // hard complete is when we've reached the hard limit
  const hardComplete = reachedHardLimit(exchange?.hardLimit, numUserMessages);
  // the app may have been closed between the last reply and the check
  const unchecked = hardComplete && !status.includes(exchangeId);

  // elapsed-time Trigger: ask the main process to re-check the Trigger when
  // the time condition falls due, even if the participant is idle
  useEffect(() => {
    if (readOnly || !exchange || exchange.completed || exchange.dismissed) {
      return undefined;
    }
    const wait = unchecked
      ? 0
      : msUntilTimeTrigger(
          { afterSeconds: exchange.timeLimit },
          { participantReplies: 0, startedAt: exchange.startedAt },
        );
    if (wait === null) {
      return undefined;
    }
    const timer = setTimeout(
      () => dispatch(checkExchangeTriggers(exchangeId)),
      wait + 250,
    );
    return (): void => clearTimeout(timer);
  }, [
    exchangeId,
    readOnly,
    unchecked,
    exchange?.startedAt,
    exchange?.timeLimit,
    exchange?.completed,
    exchange?.dismissed,
  ]);

  if (!exchange) {
    return <>{t('Exchange Not Found')}</>;
  }

  // the researcher can write a message for each limit; there is one of our
  // own for when "Done" would not be anywhere else on the screen
  const messageOnComplete =
    (hardComplete
      ? exchange.participantInstructionsOnHardComplete
      : exchange.participantInstructionsOnComplete) ||
    (hardComplete || exchange.inputType === InputType.Scale
      ? t('This exchange has been marked as completed. Please click **Done**.')
      : '');

  const handleDismiss = (): void => {
    dispatch(dismissExchange(exchangeId));
  };

  // who only reads it needs to know if there is more to read than there is
  const problem =
    !readOnly || lastProblem?.kind === 'not-loaded' ? lastProblem : undefined;

  const notices: Record<
    Problem['kind'],
    { text: string; tryAgain?: () => void }
  > = {
    'not-loaded': {
      text: t('The messages could not be loaded.'),
      tryAgain: () => dispatch(fetchMessages({ exchangeId })),
    },
    'not-saved': { text: t('Your message could not be saved. Send it again.') },
    'no-answer': {
      text: t(
        'Your message was saved, but there was no answer. Try again, or ask the person running the study for help.',
      ),
      tryAgain: () => dispatch(generateResponse({ exchangeId, interactionId })),
    },
    'not-ended': {
      text: t(
        'That did not work. Try again, or ask the person running the study for help.',
      ),
      tryAgain: handleDismiss,
    },
  };
  const notice = problem && notices[problem.kind];

  return (
    <>
      <Sheet
        sx={{
          // height: { xs: 'calc(100dvh - var(--Header-height))', lg: '100dvh' },
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: 'white',
        }}
      >
        <Box
          sx={{
            display: 'flex',
            flex: 1,
            minHeight: 0,
            px: 2,
            py: 3,
            overflowY: 'scroll',
            flexDirection: 'column-reverse',
          }}
        >
          <Stack spacing={2} justifyContent="flex-end">
            {messages.map(({ id, sender, content, recordings }) => {
              const isYou = sender?.id === participantId;
              return (
                <Stack
                  key={id}
                  direction="row"
                  spacing={2}
                  flexDirection={isYou ? 'row-reverse' : 'row'}
                >
                  {!isYou && <AvatarWithStatus src="" />}
                  {recordings ? (
                    <div>
                      {recordings.map((url) => (
                        <div key={url}>
                          <audio controls src={url} />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <ChatBubble isYou={isYou} content={content} />
                  )}
                </Stack>
              );
            })}
            {status.includes(exchangeId) && (
              <Box sx={{ maxWidth: '60%', minWidth: 'auto' }}>
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  spacing={2}
                  sx={{ mb: 0.25 }}
                >
                  <AvatarWithStatus src={robot} />
                  <MessageLoader />
                </Stack>
              </Box>
            )}
            {/* VoiceInput says itself if a message is not saved */}
            {notice &&
              !(
                problem.kind === 'not-saved' &&
                exchange.inputType === InputType.Voice
              ) && (
                <Alert
                  variant="soft"
                  color="danger"
                  endDecorator={
                    notice.tryAgain && (
                      <Button
                        size="sm"
                        color="danger"
                        onClick={notice.tryAgain}
                      >
                        {t('Try again')}
                      </Button>
                    )
                  }
                >
                  <div>
                    {notice.text}
                    {/* not meant for participants */}
                    <Typography component="details" level="body-xs">
                      <summary>{t('For the person running the study')}</summary>
                      <div>{translateMessage(problem.detail)}</div>
                    </Typography>
                  </div>
                </Alert>
              )}
            {exchange.completed && messageOnComplete && (
              <Alert
                variant="soft"
                color="success"
                endDecorator={
                  <Button
                    size="sm"
                    color="success"
                    endDecorator={<CheckIcon />}
                    sx={{ alignSelf: 'center', borderRadius: 'sm' }}
                    onClick={handleDismiss}
                    disabled={readOnly || exchange.dismissed}
                  >
                    {t('Done')}
                  </Button>
                }
              >
                <Markdown>{messageOnComplete}</Markdown>
              </Alert>
            )}
          </Stack>
        </Box>
        {!(readOnly || exchange.dismissed || hardComplete) && (
          <MessageInput
            inputType={exchange.inputType}
            participantId={participantId}
            interactionId={interactionId}
            exchangeId={exchangeId}
            completed={exchange.completed}
          />
        )}
      </Sheet>
    </>
  );
}
