// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  createAsyncThunk,
  createEntityAdapter,
  createSlice,
  isRejected,
} from '@reduxjs/toolkit';
import {
  DELETE_ONE_EXPERIMENT_CHANNEL,
  GET_MANY_EXPERIMENTS_CHANNEL,
  GET_ONE_EXPERIMENT_CHANNEL,
  PATCH_ONE_EXPERIMENT_CHANNEL,
  POST_ONE_EXPERIMENT_CHANNEL,
} from '@shared/channels';
import Experiment from '@shared/interfaces/Experiment';
import {
  PatchOneExperimentParams,
  PostOneExperimentParams,
} from '@shared/interfaces/Experiment';

import { IpcService } from '../../services/IpcService';
import { found } from '../../services/answers';

const experimentsAdapter = createEntityAdapter<Experiment>();

const initialState = experimentsAdapter.getInitialState({
  status: 'idle',
});

// thunk functions
export const fetchExperiment = createAsyncThunk(
  'experiments/fetchExperiment',
  async ({ id }: { id: string }) => {
    const response = await IpcService.send<{ experiment: Experiment }>(
      GET_ONE_EXPERIMENT_CHANNEL,
      {
        params: { query: { id } },
      },
    );
    return found(response);
  },
);

export const fetchExperiments = createAsyncThunk(
  'experiments/fetchExperiments',
  async ({ email }: { email: string }) => {
    const response = await IpcService.send<
      { experiments: Experiment[] },
      { email: string }
    >(GET_MANY_EXPERIMENTS_CHANNEL, {
      params: { email },
    });
    return response;
  },
);

export const saveNewExperiment = createAsyncThunk<
  Experiment,
  PostOneExperimentParams
>(
  'experiments/saveNewExperiment',
  async ({
    email,
    name,
    description,
    modelInstructions,
    interactionTemplates,
    participants,
  }) => {
    const response = await IpcService.send<
      { experiment: Experiment },
      PostOneExperimentParams
    >(POST_ONE_EXPERIMENT_CHANNEL, {
      params: {
        email,
        name,
        description,
        modelInstructions,
        interactionTemplates,
        participants,
      },
    });

    return found(response).experiment;
  },
);

export const deleteExperiment = createAsyncThunk<
  string | number,
  string | number
>('experiments/deleteExperiment', async (id) => {
  await IpcService.send<{ experiment: any }>(DELETE_ONE_EXPERIMENT_CHANNEL, {
    params: { id },
  });
  return id;
});

export const editExperiment = createAsyncThunk<
  Experiment,
  PatchOneExperimentParams
>(
  'experiments/editExperiment',
  async ({ id, name, description, modelInstructions }) => {
    const response = await IpcService.send<
      Experiment,
      PatchOneExperimentParams
    >(PATCH_ONE_EXPERIMENT_CHANNEL, {
      params: { id, name, description, modelInstructions },
    });
    return found(response);
  },
);

const experimentsSlice = createSlice({
  name: 'experiments',
  initialState,
  reducers: {
    experimentsCleared: experimentsAdapter.removeAll,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchExperiments.pending, (state) => {
        state.status = 'loading';
      })
      .addCase(fetchExperiments.fulfilled, (state, action) => {
        const email = action.meta.arg.email;
        const filtered = action.payload.experiments.filter(
          (experiment) => experiment.email === email,
        );
        experimentsAdapter.setAll(state, filtered);
        state.status = 'idle';
      })

      .addCase(fetchExperiment.pending, (state) => {
        state.status = 'loading';
      })
      .addCase(fetchExperiment.fulfilled, (state, action) => {
        experimentsAdapter.setOne(state, action.payload);
        state.status = 'idle';
      })
      .addCase(saveNewExperiment.fulfilled, (state, action) => {
        const experiment = action.payload;
        experimentsAdapter.addOne(state, experiment);
      })
      .addCase(deleteExperiment.fulfilled, experimentsAdapter.removeOne)
      .addCase(editExperiment.fulfilled, (state, action) => {
        const experiment = action.payload;
        experimentsAdapter.setOne(state, experiment);
      })
      .addMatcher(isRejected(fetchExperiments, fetchExperiment), (state) => {
        state.status = 'failed';
      });
  },
});

export const { experimentsCleared } = experimentsSlice.actions;

export default experimentsSlice.reducer;

export const {
  selectAll: selectExperiments,
  selectById: selectExperimentById,
} = experimentsAdapter.getSelectors((state) => state.experiments);
