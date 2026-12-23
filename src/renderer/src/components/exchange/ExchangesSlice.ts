// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  createAsyncThunk,
  createEntityAdapter,
  createSlice,
  isRejected,
} from '@reduxjs/toolkit';
import {
  CHECK_EXCHANGE_TRIGGERS_CHANNEL,
  DELETE_ONE_EXCHANGE_CHANNEL,
  GET_MANY_EXCHANGES_CHANNEL,
  GET_ONE_EXCHANGE_CHANNEL,
  START_EXCHANGE_CHANNEL,
} from '@shared/channels';
import Exchange from '@shared/interfaces/Exchange';
import { ExchangeQuery, ExchangeResponse } from '@shared/interfaces/Exchange';
import log from 'electron-log/renderer';

import { DISMISS_EXCHANGE_CHANNEL } from '../../../../shared/channels';
import { IpcService } from '../../services/IpcService';
import { found } from '../../services/answers';
import { fetchInteraction } from '../interaction/InteractionsSlice';

const exchangesAdapter = createEntityAdapter<Exchange>();

const initialState = exchangesAdapter.getInitialState({
  status: 'idle',
});

// thunk functions
export const fetchExchange = createAsyncThunk<ExchangeResponse, ExchangeQuery>(
  'exchanges/fetchExchange',
  async (query) => {
    const response = await IpcService.send<Exchange>(GET_ONE_EXCHANGE_CHANNEL, {
      params: { query },
    });
    return found(response);
  },
);

export const fetchExchanges = createAsyncThunk<Exchange[], { email: string }>(
  'exchanges/fetchExchanges',
  async ({ email }) => {
    const { exchanges } = await IpcService.send<{ exchanges: Exchange[] }>(
      GET_MANY_EXCHANGES_CHANNEL,
      { params: { email } },
    );
    return exchanges;
  },
);

export const startExchange = createAsyncThunk<ExchangeResponse, string>(
  'exchanges/startExchange',
  async (id) => {
    const response = await IpcService.send<{ exchange: Exchange }>(
      START_EXCHANGE_CHANNEL,
      {
        params: { id },
      },
    );
    log.debug(`startExchange response`);
    return found(response);
  },
);

/**
 * Asks the main process to re-check the reply-count and elapsed-time
 * conditions of an Exchange's Trigger (e.g. when a time condition falls due).
 */
export const checkExchangeTriggers = createAsyncThunk<ExchangeResponse, string>(
  'exchanges/checkExchangeTriggers',
  async (id) => {
    const response = await IpcService.send<ExchangeResponse, { id: string }>(
      CHECK_EXCHANGE_TRIGGERS_CHANNEL,
      { params: { id } },
    );
    log.debug(`checkExchangeTriggers response`);
    return response;
  },
);

export const dismissExchange = createAsyncThunk<ExchangeResponse, string>(
  'exchanges/dismissExchange',
  async (id, { dispatch }) => {
    const response = found(
      await IpcService.send<Exchange, { id: string }>(
        DISMISS_EXCHANGE_CHANNEL,
        { params: { id } },
      ),
    );

    dispatch(fetchInteraction({ id: response.interaction.id }));

    log.debug(`dismissExchange response`);
    return response;
  },
);

export const deleteOneExchange = createAsyncThunk<string, string>(
  'exchanges/deleteExchange',
  async (id) => {
    await IpcService.send<{ exchange: Exchange }>(DELETE_ONE_EXCHANGE_CHANNEL, {
      params: { id },
    });
    return id;
  },
);

const exchangesSlice = createSlice({
  name: 'exchanges',
  initialState,
  reducers: {
    exchangesCleared: exchangesAdapter.removeAll,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchExchanges.pending, (state) => {
        state.status = 'loading';
      })
      .addCase(fetchExchanges.fulfilled, (state, action) => {
        const email = action.meta.arg.email;
        const filtered = action.payload.filter(
          (exchange) => exchange.email === email,
        );
        exchangesAdapter.setAll(state, filtered);
        state.status = 'idle';
      })
      .addCase(fetchExchange.pending, (state) => {
        state.status = 'loading';
      })
      .addCase(startExchange.pending, (state) => {
        state.status = 'loading';
      })
      .addCase(dismissExchange.pending, (state) => {
        state.status = 'loading';
      })
      .addCase(fetchExchange.fulfilled, (state, action) => {
        exchangesAdapter.setOne(state, action.payload);
        state.status = 'idle';
      })
      .addCase(startExchange.fulfilled, (state, action) => {
        exchangesAdapter.setOne(state, action.payload);
        state.status = 'idle';
      })
      .addCase(dismissExchange.fulfilled, (state, action) => {
        exchangesAdapter.setOne(state, action.payload);
        state.status = 'idle';
      })
      .addCase(checkExchangeTriggers.fulfilled, (state, action) => {
        // the response is an error object if the exchange was not found
        if (action.payload && 'id' in action.payload) {
          exchangesAdapter.setOne(state, action.payload);
        }
      })
      .addCase(deleteOneExchange.fulfilled, exchangesAdapter.removeOne)
      .addMatcher(
        isRejected(
          fetchExchanges,
          fetchExchange,
          startExchange,
          dismissExchange,
        ),
        (state) => {
          state.status = 'failed';
        },
      );
  },
});
export const { exchangesCleared } = exchangesSlice.actions;

export default exchangesSlice.reducer;

export const { selectAll: selectAllExchanges, selectById: selectExchangeById } =
  exchangesAdapter.getSelectors((state) => state.exchanges);
