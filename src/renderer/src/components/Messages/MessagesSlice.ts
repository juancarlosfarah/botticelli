// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  createAsyncThunk,
  createEntityAdapter,
  createSlice,
} from '@reduxjs/toolkit';
import { GET_MESSAGES_CHANNEL, POST_MESSAGE_CHANNEL } from '@shared/channels';
import {
  GENERATE_RESPONSE_CHANNEL,
  POST_MANY_KEY_PRESS_EVENTS_CHANNEL,
} from '@shared/channels';
import {
  PostManyKeyPressEventsHandleResponse,
  PostManyKeyPressEventsParams,
  PostManyKeyPressEventsResponse,
} from '@shared/interfaces/Event';
import {
  GenerateResponseHandlerParams,
  GenerateResponseParams,
  GenerateResponseResponse,
  GetManyMessagesParams,
  GetManyMessagesResponse,
  Message,
  MessagesChanged,
  PostOneMessageHandlerParams,
  PostOneMessageParams,
} from '@shared/interfaces/Message';
import log from 'electron-log/renderer';
import delay from 'lodash.delay';

import { IpcService } from '../../services/IpcService';
import { checked } from '../../services/answers';
import { AppDispatch, RootState } from '../../store';
import {
  checkExchangeTriggers,
  dismissExchange,
  fetchExchange,
} from '../exchange/ExchangesSlice';
import { fetchInteraction } from '../interaction/InteractionsSlice';

const scrollToBottom = (): void => {
  // todo: factor out
  const delayInMillis = 500;
  delay(
    () =>
      window.scrollTo({
        top: document.body.scrollHeight,
        behavior: 'smooth',
      }),
    delayInMillis,
  );
};

export const messagesAdapter = createEntityAdapter<Message>();

/** Why the last thing that was asked for in an Exchange came to nothing. */
export type Problem = {
  /**
   * Its messages were not loaded, the participant's message was not stored,
   * the Interviewer could not answer it, or the Exchange could not be ended.
   */
  kind: 'not-loaded' | 'not-saved' | 'no-answer' | 'not-ended';
  detail: string;
};

type Details = {
  /** The Exchange that these messages belong to: the one on the screen. */
  exchangeId?: string;
  /** The Exchange of each request that has not been answered yet. */
  status: string[];
  /** By Exchange: what fails late in one says nothing about the next one. */
  problems: Record<string, Problem>;
};

const initialState = messagesAdapter.getInitialState<Details>({
  status: [],
  problems: {},
});

type ExchangeRequest = { meta: { arg: { exchangeId: string } } };
type Failed = { error: { message?: string } };

const begin = (state: Details, { meta }: ExchangeRequest): void => {
  state.status.push(meta.arg.exchangeId);
};

/** Each request ends once, so there is one to take away. */
const end = (state: Details, { meta }: ExchangeRequest): void => {
  state.status.splice(state.status.indexOf(meta.arg.exchangeId), 1);
};

/** A request that came to nothing. The participant is told in its Exchange. */
const fail =
  (kind: Problem['kind']) =>
  (state: Details, action: ExchangeRequest & Failed): void => {
    end(state, action);
    const detail = String(action.error.message);
    state.problems[action.meta.arg.exchangeId] = { kind, detail };
    scrollToBottom();
  };

/** Whether a request was about the Exchange that is on the screen now. */
const isOnScreen = (state: Details, { meta }: ExchangeRequest): boolean =>
  meta.arg.exchangeId === state.exchangeId;

export const fetchMessages = createAsyncThunk<
  GetManyMessagesResponse,
  GetManyMessagesParams
>('messages/fetchMessages', async ({ exchangeId }) => {
  return await IpcService.send<GetManyMessagesResponse, GetManyMessagesParams>(
    GET_MESSAGES_CHANNEL,
    {
      params: { exchangeId },
    },
  );
});

export const saveNewMessage = createAsyncThunk<Message, PostOneMessageParams>(
  'messages/saveNewMessage',
  async (
    {
      interactionId,
      exchangeId,
      content,
      evaluate,
      sender,
      keyPressEvents,
      inputType,
    },
    { dispatch },
  ) => {
    log.debug(`saving a message for exchange ${exchangeId}`);

    const response = checked(
      await IpcService.send<Message, PostOneMessageHandlerParams>(
        POST_MESSAGE_CHANNEL,
        { params: { exchangeId, content, sender, inputType } },
      ),
    );

    // debug
    log.debug(`saveNewMessage response`);

    // a reply by voice has none
    if (keyPressEvents) {
      log.debug('saving keypress events');
      dispatch(
        postManyKeyPressEvents({ messageId: response.id, keyPressEvents }),
      );
    }

    // generate a response, or (for rating items, which get no follow-up
    // Question) just check the Exchange's Trigger
    if (evaluate) {
      dispatch(generateResponse({ exchangeId, interactionId }));
    } else {
      dispatch(checkExchangeTriggers(exchangeId));
    }

    return response;
  },
);

export const generateResponse = createAsyncThunk<
  GenerateResponseResponse,
  GenerateResponseParams
>(
  'messages/generateResponse',
  async ({ exchangeId, interactionId }, { dispatch }) => {
    // debug
    log.debug(`generateResponse:`, exchangeId);

    const response = await IpcService.send<
      GenerateResponseResponse,
      GenerateResponseHandlerParams
    >(GENERATE_RESPONSE_CHANNEL, {
      params: { exchangeId },
    });

    // the Exchange can be complete although the model has failed
    dispatch(fetchExchange({ id: exchangeId }));
    dispatch(fetchInteraction({ id: interactionId }));

    // debug
    log.debug(`generateResponse response`);

    return checked(response);
  },
);

/**
 * Loads the messages again if the main process has stored one for the
 * Exchange on the screen that is not there: a Question that was asked for
 * before the page was loaded again.
 */
export const messagesChanged =
  ({ exchangeId, messageId }: MessagesChanged) =>
  (dispatch: AppDispatch, getState: () => RootState): void => {
    const { messages } = getState();
    if (messages.exchangeId === exchangeId && !messages.entities[messageId]) {
      dispatch(fetchMessages({ exchangeId }));
      // it can have completed the Exchange
      dispatch(fetchExchange({ id: exchangeId }));
    }
  };

export const postManyKeyPressEvents = createAsyncThunk<
  PostManyKeyPressEventsResponse,
  PostManyKeyPressEventsParams
>('events/postManyKeyPressEvents', async ({ messageId, keyPressEvents }) => {
  log.debug(`postManyKeyPressEvents request`);
  await IpcService.send<
    PostManyKeyPressEventsHandleResponse,
    PostManyKeyPressEventsParams
  >(POST_MANY_KEY_PRESS_EVENTS_CHANNEL, {
    params: {
      messageId,
      keyPressEvents,
    },
  });
  log.debug(`postManyKeyPressEvents response`);
});

const messagesSlice = createSlice({
  name: 'messages',
  initialState,
  reducers: {
    updateMessage: (state, action) => {
      messagesAdapter.updateOne(state, action.payload);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchMessages.pending, (state, action) => {
        begin(state, action);
        const { exchangeId } = action.meta.arg;
        if (!isOnScreen(state, action)) {
          messagesAdapter.removeAll(state);
          state.exchangeId = exchangeId;
        }
        if (state.problems[exchangeId]?.kind === 'not-loaded') {
          delete state.problems[exchangeId];
        }
      })
      .addCase(fetchMessages.fulfilled, (state, action) => {
        end(state, action);
        // debug
        log.debug(
          `fetchMessages.fulfilled: ${action.payload?.length} messages`,
        );
        if (isOnScreen(state, action)) {
          messagesAdapter.setAll(state, action.payload);
        }
      })
      .addCase(fetchMessages.rejected, fail('not-loaded'))
      .addCase(saveNewMessage.pending, (state, action) => {
        begin(state, action);
        delete state.problems[action.meta.arg.exchangeId];
      })
      .addCase(saveNewMessage.fulfilled, (state, action) => {
        end(state, action);
        if (isOnScreen(state, action)) {
          messagesAdapter.addOne(state, action.payload);
        }
        scrollToBottom();
      })
      .addCase(saveNewMessage.rejected, fail('not-saved'))
      .addCase(generateResponse.pending, (state, action) => {
        begin(state, action);
        delete state.problems[action.meta.arg.exchangeId];
        scrollToBottom();
      })
      .addCase(generateResponse.fulfilled, (state, action) => {
        end(state, action);
        // the participant may have gone on to the next Exchange
        if (action.payload && isOnScreen(state, action)) {
          messagesAdapter.addOne(state, action.payload);
        }
        scrollToBottom();
      })
      .addCase(generateResponse.rejected, fail('no-answer'))
      .addCase(dismissExchange.pending, (state, { meta }) => {
        delete state.problems[meta.arg];
      })
      .addCase(dismissExchange.rejected, (state, { meta, error }) => {
        const detail = String(error.message);
        state.problems[meta.arg] = { kind: 'not-ended', detail };
      });
  },
});

export const { updateMessage } = messagesSlice.actions;

export default messagesSlice.reducer;

export const { selectAll: selectMessages } = messagesAdapter.getSelectors(
  (state: RootState) => state.messages,
);
