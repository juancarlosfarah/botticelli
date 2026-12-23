// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch } from 'react-redux';

import CheckIcon from '@mui/icons-material/CheckRounded';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import { Stack } from '@mui/joy';
import Box from '@mui/joy/Box';
import Button from '@mui/joy/Button';
import FormControl from '@mui/joy/FormControl';
import Textarea from '@mui/joy/Textarea';

import InputType from '@shared/enums/InputType';
import { KeyPressData } from '@shared/interfaces/Event';

import { AppDispatch } from '../../store';
import { dismissExchange } from '../exchange/ExchangesSlice';
import { saveNewMessage } from './MessagesSlice';

export type TextInputProps = {
  exchangeId: string;
  interactionId: string;
  participantId: string;
  completed: boolean;
  inputType: InputType;
};

export default function TextInput({
  exchangeId,
  participantId,
  interactionId,
  completed,
  inputType,
}: TextInputProps): ReactElement {
  const textAreaRef = useRef<HTMLDivElement>(null);
  const [textAreaValue, setTextAreaValue] = useState('');
  const [keypressData, setKeypressData] = useState<KeyPressData[]>([]);

  const dispatch = useDispatch<AppDispatch>();

  const { t } = useTranslation();

  const focusOnTextArea = (): void => {
    const textareaElement = textAreaRef?.current?.querySelector('textarea');
    if (textareaElement) {
      textareaElement.focus();
    }
  };

  useEffect(() => {
    focusOnTextArea();
  });

  // sends the message with the key presses recorded while it was typed; the
  // buffer is cleared however the message is sent (Enter key or Send button),
  // so key presses are never attributed to the next message as well
  const send = (keyPressEvents: KeyPressData[]): void => {
    if (textAreaValue.trim() === '') {
      // nothing to send: keep every key press for the message being typed
      setKeypressData(keyPressEvents);
    } else {
      setKeypressData([]);
      dispatch(
        saveNewMessage({
          interactionId,
          exchangeId,
          inputType,
          keyPressEvents,
          content: textAreaValue,
          evaluate: true,
          sender: {
            id: participantId,
            type: 'user',
          },
        }),
      )
        .unwrap()
        .catch(() => {
          // not stored: put it back, before what has been typed since
          setTextAreaValue((since) =>
            since ? `${textAreaValue}\n${since}` : textAreaValue,
          );
          setKeypressData((since) => [...keyPressEvents, ...since]);
        });
      setTextAreaValue('');

      // focus on the text area
      focusOnTextArea();
    }
  };

  const handleClick = (): void => send(keypressData);

  const handleDismiss = (): void => {
    dispatch(dismissExchange(exchangeId));
  };

  return (
    <Box sx={{ px: 2, pb: 3 }}>
      <FormControl>
        <Textarea
          placeholder={t('Type something here…')}
          aria-label={t('Message')}
          ref={textAreaRef}
          onChange={(e): void => {
            setTextAreaValue(e.target.value);
          }}
          value={textAreaValue}
          minRows={3}
          maxRows={10}
          endDecorator={
            <Stack
              direction="row"
              justifyContent="end"
              alignItems="center"
              flexGrow={1}
              sx={{
                py: 1,
                px: 1,
                borderTop: '1px solid',
                borderColor: 'divider',
              }}
            >
              {completed && (
                <Button
                  size="sm"
                  color="success"
                  endDecorator={<CheckIcon />}
                  sx={{ alignSelf: 'center', borderRadius: 'sm' }}
                  onClick={handleDismiss}
                >
                  Done
                </Button>
              )}
              <Button
                size="sm"
                color="primary"
                sx={{ ml: 1, alignSelf: 'center', borderRadius: 'sm' }}
                endDecorator={<SendRoundedIcon />}
                onClick={handleClick}
              >
                {t('Send')}
              </Button>
            </Stack>
          }
          onKeyDown={(event): void => {
            // `timeStamp` is relative to the page's time origin, which is
            // recorded with it so that absolute times can be recovered
            const recorded = [
              ...keypressData,
              {
                timestamp: event.timeStamp,
                key: event.key,
                timeOrigin: performance.timeOrigin,
              },
            ];
            // submit with enter key (and no other key pressed), including the
            // Enter key press itself in the record; an input method, such as
            // the ones for Japanese or Chinese, needs Enter for itself
            if (
              event.key === 'Enter' &&
              !event.nativeEvent.isComposing &&
              !(event.metaKey || event.ctrlKey || event.shiftKey)
            ) {
              event.preventDefault();
              send(recorded);
            } else {
              setKeypressData(recorded);
            }
          }}
          sx={{
            '& textarea:first-of-type': {
              minHeight: 72,
            },
          }}
        />
      </FormControl>
    </Box>
  );
}
