// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  createAsyncThunk,
  createEntityAdapter,
  createSelector,
  createSlice,
} from '@reduxjs/toolkit';
import {
  DELETE_MESSAGE_CHANNEL,
  GET_MESSAGES_CHANNEL,
  GET_MESSAGE_CHANNEL,
  POST_MESSAGE_CHANNEL,
} from '@shared/channels';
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
  DeleteOneMessageHandlerParams,
  DeleteOneMessageParams,
  DeleteOneMessageResponse,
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
import { AppDispatch, RootState } from '../../store';
import {
  checkExchangeTriggers,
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

/** Why the last thing the participant did in an Exchange came to nothing. */
export type Problem = {
  exchangeId: string;
  /** Their message was not stored, or the Interviewer could not answer it. */
  kind: 'not-saved' | 'no-answer';
  detail?: string;
};

type Details = {
  /** The Exchange that these messages belong to: the one on the screen. */
  exchangeId?: string;
  /** The Exchange of each request that has not been answered yet. */
  status: string[];
  problem: Problem | null;
};

const initialState = messagesAdapter.getInitialState<Details>({
  status: [],
  problem: null,
});

type ExchangeRequest = { meta: { arg: { exchangeId: string } } };

const begin = (state: Details, { meta }: ExchangeRequest): void => {
  state.status.push(meta.arg.exchangeId);
};

const end = (state: Details, { meta }: ExchangeRequest): void => {
  const nth = state.status.indexOf(meta.arg.exchangeId);
  if (nth !== -1) {
    state.status.splice(nth, 1);
  }
};

/** Whether a request was about the Exchange that is on the screen now. */
const isOnScreen = (state: Details, { meta }: ExchangeRequest): boolean =>
  meta.arg.exchangeId === state.exchangeId;

/** The main process answers `{ error }` to a request that has failed. */
const checked = <T extends object | null>(
  response: T | { error: string },
): T => {
  if (response && 'error' in response) {
    throw new Error(response.error);
  }
  return response;
};

// thunk functions
export const fetchMessage = createAsyncThunk(
  'messages/fetchMessage',
  async (query) => {
    const response = await IpcService.send<{ message: any }>(
      GET_MESSAGE_CHANNEL,
      {
        params: { query },
      },
    );

    // debugging
    log.debug(`fetchMessage response`);

    return response;
  },
);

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

    // todo: save keypress data
    if (response?.id && keyPressEvents) {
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

export const deleteMessage = createAsyncThunk<
  DeleteOneMessageResponse,
  DeleteOneMessageHandlerParams
>('messages/deleteMessage', async (id) => {
  await IpcService.send<DeleteOneMessageResponse, DeleteOneMessageParams>(
    DELETE_MESSAGE_CHANNEL,
    {
      params: { id },
    },
  );
  log.debug(`deleteMessage response`);
  return id;
});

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
    messageDeleted: messagesAdapter.removeOne,
    updateMessage: (state, action) => {
      messagesAdapter.updateOne(state, action.payload);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchMessages.pending, (state, action) => {
        begin(state, action);
        if (!isOnScreen(state, action)) {
          messagesAdapter.removeAll(state);
          state.exchangeId = action.meta.arg.exchangeId;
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
      .addCase(saveNewMessage.pending, (state, action) => {
        begin(state, action);
        state.problem = null;
      })
      .addCase(saveNewMessage.fulfilled, (state, action) => {
        end(state, action);
        if (isOnScreen(state, action)) {
          messagesAdapter.addOne(state, action.payload);
        }
        scrollToBottom();
      })
      .addCase(saveNewMessage.rejected, (state, action) => {
        end(state, action);
        state.problem = {
          exchangeId: action.meta.arg.exchangeId,
          kind: 'not-saved',
        };
        scrollToBottom();
      })
      .addCase(generateResponse.pending, (state, action) => {
        begin(state, action);
        state.problem = null;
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
      .addCase(generateResponse.rejected, (state, action) => {
        end(state, action);
        state.problem = {
          exchangeId: action.meta.arg.exchangeId,
          kind: 'no-answer',
          detail: action.error.message,
        };
        scrollToBottom();
      })
      .addCase(deleteMessage.fulfilled, messagesAdapter.removeOne);
  },
});

export const { messageDeleted, updateMessage } = messagesSlice.actions;

export default messagesSlice.reducer;

export const { selectAll: selectMessages, selectById: selectMessageById } =
  messagesAdapter.getSelectors((state: RootState) => state.messages);

export const selectMessageIds = createSelector(
  // First, pass one or more "input selector" functions:
  selectMessages,
  // Then, an "output selector" that receives all the input results as arguments
  // and returns a final result value
  (messages) => messages.map((message) => message.id),
);
