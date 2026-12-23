// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  createAsyncThunk,
  createEntityAdapter,
  createSlice,
  isRejected,
} from '@reduxjs/toolkit';
import Trigger from '@shared/interfaces/Trigger';
import { PatchOneTriggerParams } from '@shared/interfaces/Trigger';

import {
  DELETE_ONE_TRIGGER_CHANNEL,
  GET_MANY_TRIGGERS_CHANNEL,
  GET_ONE_TRIGGER_CHANNEL,
  PATCH_ONE_TRIGGER_CHANNEL,
  POST_ONE_TRIGGER_CHANNEL,
} from '../../../../shared/channels';
import Agent from '../../../../shared/interfaces/Agent';
import { IpcService } from '../../services/IpcService';
import { found } from '../../services/answers';

const triggersAdapter = createEntityAdapter<Trigger>();

const initialState = triggersAdapter.getInitialState({
  status: 'idle',
});

// thunk functions
export const fetchTrigger = createAsyncThunk(
  'triggers/fetchTrigger',
  async ({ id }: { id: string }) => {
    const response = await IpcService.send<Trigger, { id: string }>(
      GET_ONE_TRIGGER_CHANNEL,
      { params: { id } },
    );

    return found(response);
  },
);

export const fetchTriggers = createAsyncThunk(
  'triggers/fetchTriggers',
  async ({ email }: { email: string }) => {
    const response = await IpcService.send<{ triggers: Trigger[] }>(
      GET_MANY_TRIGGERS_CHANNEL,
      { params: { email } },
    );
    return response;
  },
);

export const saveNewTrigger = createAsyncThunk<
  Trigger,
  {
    name: string;
    description: string;
    criteria: string;
    evaluator: Agent;
    email: string;
  }
>(
  'triggers/saveNewTrigger',
  async ({ description, criteria, name, evaluator, email }) => {
    const response = await IpcService.send<{ trigger: Trigger }>(
      POST_ONE_TRIGGER_CHANNEL,
      {
        params: {
          name,
          description,
          criteria,
          evaluator,
          email,
        },
      },
    );
    return found(response);
  },
);

export const deleteTrigger = createAsyncThunk<string | number, string | number>(
  'triggers/deleteTrigger',
  async (id) => {
    await IpcService.send<{ trigger: Trigger }>(DELETE_ONE_TRIGGER_CHANNEL, {
      params: { id },
    });
    return id;
  },
);

export const editTrigger = createAsyncThunk<Trigger, PatchOneTriggerParams>(
  'triggers/editTrigger',
  async ({ id, name, description }) => {
    const response = await IpcService.send<Trigger, PatchOneTriggerParams>(
      PATCH_ONE_TRIGGER_CHANNEL,
      {
        params: { id, name, description },
      },
    );
    return found(response);
  },
);

const triggersSlice = createSlice({
  name: 'triggers',
  initialState,
  reducers: {
    triggersCleared: triggersAdapter.removeAll,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchTriggers.pending, (state) => {
        state.status = 'loading';
      })
      .addCase(fetchTriggers.fulfilled, (state, action) => {
        const email = action.meta.arg.email;
        const filtered = action.payload.triggers.filter(
          (s) => s.email === email,
        );
        triggersAdapter.setAll(state, filtered);
        state.status = 'idle';
      })
      .addCase(fetchTrigger.fulfilled, (state, action) => {
        triggersAdapter.setOne(state, action.payload);
      })
      .addCase(saveNewTrigger.fulfilled, (state, action) => {
        const trigger = action.payload;
        triggersAdapter.upsertOne(state, trigger);
      })
      .addCase(deleteTrigger.fulfilled, triggersAdapter.removeOne)
      .addCase(editTrigger.fulfilled, (state, action) => {
        const trigger = action.payload;
        triggersAdapter.setOne(state, trigger);
      })
      .addMatcher(isRejected(fetchTriggers), (state) => {
        state.status = 'failed';
      });
  },
});

export const { triggersCleared } = triggersSlice.actions;

export default triggersSlice.reducer;

export const { selectAll: selectTriggers, selectById: selectTriggerById } =
  triggersAdapter.getSelectors((state) => state.triggers);
