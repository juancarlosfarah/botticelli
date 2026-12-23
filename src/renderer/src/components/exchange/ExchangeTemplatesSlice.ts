// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  createAsyncThunk,
  createEntityAdapter,
  createSlice,
  isRejected,
} from '@reduxjs/toolkit';
import {
  DELETE_ONE_EXCHANGE_TEMPLATE_CHANNEL,
  GET_MANY_EXCHANGE_TEMPLATES_CHANNEL,
  GET_ONE_EXCHANGE_TEMPLATE_CHANNEL,
  PATCH_ONE_EXCHANGE_TEMPLATE_CHANNEL,
  POST_ONE_EXCHANGE_TEMPLATE_CHANNEL,
} from '@shared/channels';
import ExchangeTemplate from '@shared/interfaces/ExchangeTemplate';
import {
  DeleteOneExchangeParams,
  PatchOneExchangeTemplateParams,
  PostOneExchangeTemplateParams,
  PostOneExchangeTemplateResponse,
} from '@shared/interfaces/ExchangeTemplate';

import { IpcService } from '../../services/IpcService';
import { found } from '../../services/answers';
import { RootState } from '../../store';

const exchangeTemplatesAdapter = createEntityAdapter<ExchangeTemplate>();

const initialState = exchangeTemplatesAdapter.getInitialState({
  status: 'idle',
});

// thunk functions
export const fetchExchangeTemplate = createAsyncThunk<
  { exchangeTemplate: ExchangeTemplate },
  { id: string }
>('exchangeTemplates/fetchExchangeTemplate', async ({ id }) => {
  const response = await IpcService.send<{
    exchangeTemplate: ExchangeTemplate;
  }>(GET_ONE_EXCHANGE_TEMPLATE_CHANNEL, {
    params: { id },
  });
  return found(response);
});

export const fetchExchangeTemplates = createAsyncThunk<
  ExchangeTemplate[],
  { email: string }
>('exchangeTemplates/fetchExchangeTemplates', async ({ email }) => {
  const { exchangeTemplates } = await IpcService.send<{
    exchangeTemplates: ExchangeTemplate[];
  }>(GET_MANY_EXCHANGE_TEMPLATES_CHANNEL, {
    params: { email },
  });

  return exchangeTemplates;
});

export const saveNewExchangeTemplate = createAsyncThunk<
  PostOneExchangeTemplateResponse,
  PostOneExchangeTemplateParams
>(
  'exchangeTemplates/saveNewExchangeTemplate',
  async ({
    name,
    description,
    instructions,
    participantInstructionsOnComplete,
    assistant,
    triggers,
    cue,
    inputType,
    softLimit,
    hardLimit,
    timeLimit,
    email,
  }) => {
    const response = await IpcService.send<
      PostOneExchangeTemplateResponse,
      PostOneExchangeTemplateParams
    >(POST_ONE_EXCHANGE_TEMPLATE_CHANNEL, {
      params: {
        name,
        description,
        instructions,
        participantInstructionsOnComplete,
        assistant,
        triggers,
        cue,
        inputType,
        softLimit,
        hardLimit,
        timeLimit,
        email,
      },
    });
    return found(response);
  },
);

export const deleteOneExchangeTemplate = createAsyncThunk<
  string,
  DeleteOneExchangeParams
>('exchangeTemplates/deleteExchangeTemplate', async (id) => {
  await IpcService.send<ExchangeTemplate, { id }>(
    DELETE_ONE_EXCHANGE_TEMPLATE_CHANNEL,
    {
      params: { id },
    },
  );
  return id;
});

export const editExchangeTemplate = createAsyncThunk<
  ExchangeTemplate,
  PatchOneExchangeTemplateParams
>('exchangeTemplates/editExchangeTemplate', async (params) => {
  const response = await IpcService.send<
    ExchangeTemplate,
    PatchOneExchangeTemplateParams
  >(PATCH_ONE_EXCHANGE_TEMPLATE_CHANNEL, { params });
  return found(response);
});

const exchangeTemplatesSlice = createSlice({
  name: 'exchangeTemplates',
  initialState,
  reducers: {
    exchangeTemplatesCleared: exchangeTemplatesAdapter.removeAll,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchExchangeTemplates.pending, (state) => {
        state.status = 'loading';
      })
      .addCase(fetchExchangeTemplates.fulfilled, (state, action) => {
        const email = action.meta.arg.email;
        const filtered = action.payload.filter(
          (template) => template.email === email,
        );
        exchangeTemplatesAdapter.setAll(state, filtered);
        state.status = 'idle';
      })
      .addCase(fetchExchangeTemplate.pending, (state) => {
        state.status = 'loading';
      })
      .addCase(fetchExchangeTemplate.fulfilled, (state, action) => {
        const exchangeTemplate = action.payload;
        exchangeTemplatesAdapter.setOne(state, exchangeTemplate);
        state.status = 'idle';
      })
      .addCase(saveNewExchangeTemplate.fulfilled, (state, action) => {
        const exchangeTemplate = action.payload;
        exchangeTemplatesAdapter.addOne(state, exchangeTemplate);
      })
      .addCase(
        deleteOneExchangeTemplate.fulfilled,
        exchangeTemplatesAdapter.removeOne,
      )
      .addCase(editExchangeTemplate.fulfilled, (state, action) => {
        const exchangeTemplate = action.payload;
        exchangeTemplatesAdapter.setOne(state, exchangeTemplate);
      })
      .addMatcher(
        isRejected(fetchExchangeTemplates, fetchExchangeTemplate),
        (state) => {
          state.status = 'failed';
        },
      );

    // // example of how to add a case that listens to actions from a different slice
    // .addCase(fetchInteractionTemplate.fulfilled, (state, action) => {
    //   const interactionTemplate = action.payload;
    //   const exchangeTemplates = interactionTemplate.exchangeTemplates.map(
    //     (interactionTemplateExchangeTemplate) =>
    //       interactionTemplateExchangeTemplate.exchangeTemplate,
    //   );
    //   exchangeTemplatesAdapter.setMany(state, exchangeTemplates);
    //   state.status = 'idle';
    // });
  },
});

export default exchangeTemplatesSlice.reducer;
export const { exchangeTemplatesCleared } = exchangeTemplatesSlice.actions;

export const {
  selectAll: selectAllExchangeTemplates,
  selectById: selectExchangeTemplateById,
} = exchangeTemplatesAdapter.getSelectors(
  (state: RootState) => state.exchangeTemplates,
);

// // example of how to add custom arguments to a selector
// export const selectExchangeTemplatesByIds = createSelector(
//   // First, pass one or more "input selector" functions:
//   selectAllExchangeTemplates,
//   (_, ids) => ids,
//   // Then, an "output selector" that receives all the input results as arguments
//   // and returns a final result value
//   (exchangeTemplates, ids = []) => {
//     console.log(exchangeTemplates, ids);
//     return exchangeTemplates.filter((exchangeTemplate) =>
//       ids.includes(exchangeTemplate.id),
//     );
//   },
// );
