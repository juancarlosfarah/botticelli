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
import { AppDispatch, RootState } from '../../store';
import { MessageProps } from '../../types';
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
  fetchMessages,
  generateResponse,
  messagesChanged,
  saveNewMessage,
  selectMessages,
} from './MessagesSlice';

type MessagesPaneProps = {
  exchangeId: string;
  participantId: string;
  interactionId: string;
  readOnly?: boolean;
};

function bufferToBlobUrl(buffer: Buffer): string {
  // Convert the Buffer to a Uint8Array
  const uint8Array = new Uint8Array(buffer);

  // Create a Blob from the Uint8Array
  const blob = new Blob([uint8Array], { type: 'audio/wav' });

  // Create a URL for the Blob
  return URL.createObjectURL(blob);
}

export default function MessagesPane({
  exchangeId,
  interactionId,
  participantId,
  readOnly = false,
}: MessagesPaneProps): React.ReactElement {
  // the Exchanges whose messages are being loaded, saved or answered
  const status = useSelector((state: RootState) => state.messages.status);
  const lastProblem = useSelector((state: RootState) => state.messages.problem);

  const [textAreaValue, setTextAreaValue] = React.useState('');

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

  const problem =
    !readOnly && lastProblem?.exchangeId === exchangeId ? lastProblem : null;

  const handleTryAgain = (): void => {
    dispatch(generateResponse({ exchangeId, interactionId }));
  };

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
        {/*<MessagesPaneHeader sender={conversation.sender} />*/}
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
            {messages.map((message: MessageProps, index: number) => {
              const isYou = message?.sender?.id === participantId;

              {
                if (
                  isYou &&
                  Array.isArray(message.audioBlobs) &&
                  message.audioBlobs.length > 0
                ) {
                  const urls = message.audioBlobs.map((blob) =>
                    URL.createObjectURL(blob),
                  );

                  return (
                    <Stack
                      key={index}
                      direction="row"
                      spacing={2}
                      flexDirection={isYou ? 'row-reverse' : 'row'}
                    >
                      <div>
                        {urls.map((url, index) => (
                          <div key={index}>
                            <audio controls>
                              <source src={url} type="audio/wav" />
                              Your browser does not support the audio element.
                            </audio>
                          </div>
                        ))}
                      </div>
                    </Stack>
                  );
                } else {
                  return (
                    <Stack
                      key={index}
                      direction="row"
                      spacing={2}
                      flexDirection={isYou ? 'row-reverse' : 'row'}
                    >
                      {!isYou && <AvatarWithStatus online src="" />}
                      <ChatBubble
                        variant={isYou ? 'sent' : 'received'}
                        content={message.content}
                        attachment={false}
                        sender={message?.sender}
                        timestamp={message.timestamp}
                        audioBlobs={message.audioBlobs}
                        participantId={participantId}
                      />
                    </Stack>
                  );
                }
              }
            })}
            {status.includes(exchangeId) && (
              <Box sx={{ maxWidth: '60%', minWidth: 'auto' }}>
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  spacing={2}
                  sx={{ mb: 0.25 }}
                >
                  <AvatarWithStatus online src={robot} />
                  <MessageLoader />
                </Stack>
              </Box>
            )}
            {/* VoiceInput says so itself */}
            {problem?.kind === 'not-saved' &&
              exchange.inputType !== InputType.Voice && (
                <Alert variant="soft" color="danger">
                  {t('Your message could not be saved. Send it again.')}
                </Alert>
              )}
            {problem?.kind === 'no-answer' && (
              <Alert
                variant="soft"
                color="danger"
                endDecorator={
                  <Button size="sm" color="danger" onClick={handleTryAgain}>
                    {t('Try again')}
                  </Button>
                }
              >
                <div>
                  {t(
                    'Your message was saved, but there was no answer. Try again, or ask the person running the study for help.',
                  )}
                  <Typography level="body-xs">{problem.detail}</Typography>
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
            textAreaValue={textAreaValue}
            setTextAreaValue={setTextAreaValue}
            completed={exchange.completed}
            onSubmit={(keyPressEvents): void => {
              dispatch(
                saveNewMessage({
                  interactionId,
                  exchangeId,
                  keyPressEvents,
                  content: textAreaValue,
                  evaluate: true,
                  inputType: exchange.inputType,
                  sender: {
                    id: participantId,
                    type: 'user',
                  },
                }),
              );
            }}
          />
        )}
      </Sheet>
    </>
  );
}
