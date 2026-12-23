// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  createAsyncThunk,
  createEntityAdapter,
  createSelector,
  createSlice,
  isRejected,
} from '@reduxjs/toolkit';
import {
  DELETE_AGENT_CHANNEL,
  GET_AGENTS_CHANNEL,
  GET_AGENT_CHANNEL,
  PATCH_ONE_ARTIFICIAL_ASSISTANT_CHANNEL,
  PATCH_ONE_ARTIFICIAL_EVALUATOR_CHANNEL,
  PATCH_ONE_ARTIFICIAL_PARTICIPANT_CHANNEL,
  PATCH_ONE_HUMAN_ASSISTANT_CHANNEL,
  PATCH_ONE_HUMAN_PARTICIPANT_CHANNEL,
  POST_ONE_ARTIFICIAL_ASSISTANT_CHANNEL,
  POST_ONE_ARTIFICIAL_EVALUATOR_CHANNEL,
  POST_ONE_ARTIFICIAL_PARTICIPANT_CHANNEL,
  POST_ONE_HUMAN_ASSISTANT_CHANNEL,
  POST_ONE_HUMAN_PARTICIPANT_CHANNEL,
} from '@shared/channels';
import Agent, { PatchOneAgentParams } from '@shared/interfaces/Agent';
import { ModelSettings } from '@shared/llm/providers';
import log from 'electron-log/renderer';

import { IpcService } from '../../services/IpcService';
import { found } from '../../services/answers';

/** An agent, or the reason it could not be saved. */
type AgentResponse = Agent & { error?: string };

/** An Interviewer or Evaluator, with the language model it uses. */
type NewModelAgentParams = {
  name: string;
  description: string;
  email: string | null;
} & Partial<ModelSettings>;

type NewParticipantParams = {
  name: string;
  description: string;
  email: string | null;
  /** The Participant prompt layer (optional). */
  modelInstructions?: string;
};

const agentsAdapter = createEntityAdapter<Agent>();

const initialState = agentsAdapter.getInitialState({
  status: 'idle',
});

type AgentQuery = { id?: string };

// thunk functions
export const fetchAgent = createAsyncThunk(
  'agents/fetchAgent',
  async (query: AgentQuery) => {
    const response = await IpcService.send<Agent, { query: AgentQuery }>(
      GET_AGENT_CHANNEL,
      {
        params: { query },
      },
    );

    return found(response);
  },
);

export const fetchAgents = createAsyncThunk(
  'agents/fetchAgents',
  async ({ email }: { email: string }) => {
    const response = await IpcService.send<{ agents: Agent[] }>(
      GET_AGENTS_CHANNEL,
      {
        params: { email },
      },
    );
    return response;
  },
);

export const saveNewArtificialAssistant = createAsyncThunk<
  Agent,
  NewModelAgentParams,
  { rejectValue: string }
>(
  'agents/artificial/assistants/saveNew',
  async (params, { rejectWithValue }) => {
    const response = await IpcService.send<AgentResponse, NewModelAgentParams>(
      POST_ONE_ARTIFICIAL_ASSISTANT_CHANNEL,
      { params },
    );
    return response.error ? rejectWithValue(response.error) : response;
  },
);

export const saveNewArtificialParticipant = createAsyncThunk<
  Agent,
  NewParticipantParams
>(
  'agents/artificial/participant/saveNew',
  async ({ description, name, email, modelInstructions }) => {
    const response = await IpcService.send<Agent, NewParticipantParams>(
      POST_ONE_ARTIFICIAL_PARTICIPANT_CHANNEL,
      {
        params: {
          description,
          name,
          email,
          modelInstructions,
        },
      },
    );
    return found(response);
  },
);

export const saveNewArtificialEvaluator = createAsyncThunk<
  Agent,
  NewModelAgentParams,
  { rejectValue: string }
>(
  'agents/artificial/evaluator/saveNew',
  async (params, { rejectWithValue }) => {
    const response = await IpcService.send<AgentResponse, NewModelAgentParams>(
      POST_ONE_ARTIFICIAL_EVALUATOR_CHANNEL,
      { params },
    );
    return response.error ? rejectWithValue(response.error) : response;
  },
);

export const saveNewHumanAssistant = createAsyncThunk<
  Agent,
  { description: string; instructions: string }
>('agents/human/assistants/saveNew', async ({ description, name, email }) => {
  const response = await IpcService.send<{ agent: Agent }>(
    POST_ONE_HUMAN_ASSISTANT_CHANNEL,
    {
      params: {
        description,
        name,
        email,
      },
    },
  );
  return found(response);
});

export const saveNewHumanParticipant = createAsyncThunk<
  Agent,
  NewParticipantParams
>(
  'agents/human/participant/saveNew',
  async ({ description, name, email, modelInstructions }) => {
    const response = await IpcService.send<Agent, NewParticipantParams>(
      POST_ONE_HUMAN_PARTICIPANT_CHANNEL,
      {
        params: {
          description,
          name,
          email,
          modelInstructions,
        },
      },
    );
    return found(response);
  },
);

export const deleteAgent = createAsyncThunk<string | number, string | number>(
  'agents/deleteAgent',
  async (id) => {
    await IpcService.send<{ agent: Agent }>(DELETE_AGENT_CHANNEL, {
      params: { id },
    });
    return id;
  },
);

export const editArtificialAssistant = createAsyncThunk<
  Agent,
  PatchOneAgentParams,
  { rejectValue: string }
>('agents/editArtificialAssistant', async (params, { rejectWithValue }) => {
  log.debug(`editing interviewer ${params.id}`);
  const response = await IpcService.send<AgentResponse, PatchOneAgentParams>(
    PATCH_ONE_ARTIFICIAL_ASSISTANT_CHANNEL,
    { params },
  );
  return response.error ? rejectWithValue(response.error) : response;
});
export const editArtificialEvaluator = createAsyncThunk<
  Agent,
  PatchOneAgentParams,
  { rejectValue: string }
>('agents/editArtificialEvaluator', async (params, { rejectWithValue }) => {
  log.debug(`editing evaluator ${params.id}`);
  const response = await IpcService.send<AgentResponse, PatchOneAgentParams>(
    PATCH_ONE_ARTIFICIAL_EVALUATOR_CHANNEL,
    { params },
  );
  return response.error ? rejectWithValue(response.error) : response;
});

export const editArtificialParticipant = createAsyncThunk<
  Agent,
  PatchOneAgentParams
>(
  'agents/editArtificialParticipant',
  async ({ id, name, description, modelInstructions }) => {
    log.debug(`editing artificial participant ${id}`);
    const response = await IpcService.send<Agent, PatchOneAgentParams>(
      PATCH_ONE_ARTIFICIAL_PARTICIPANT_CHANNEL,
      {
        params: { id, name, description, modelInstructions },
      },
    );
    return found(response);
  },
);

export const editHumanAssistant = createAsyncThunk<Agent, PatchOneAgentParams>(
  'agents/editHumanAssistant',
  async ({ id, name, description }) => {
    log.debug(`editing human assistant ${id}`);
    const response = await IpcService.send<Agent, PatchOneAgentParams>(
      PATCH_ONE_HUMAN_ASSISTANT_CHANNEL,
      {
        params: { id, name, description },
      },
    );
    return found(response);
  },
);

export const editHumanParticipant = createAsyncThunk<
  Agent,
  PatchOneAgentParams
>(
  'agents/editHumanParticipant',
  async ({ id, name, description, modelInstructions }) => {
    log.debug(`editing human participant ${id}`);
    const response = await IpcService.send<Agent, PatchOneAgentParams>(
      PATCH_ONE_HUMAN_PARTICIPANT_CHANNEL,
      {
        params: { id, name, description, modelInstructions },
      },
    );
    return found(response);
  },
);

const agentsSlice = createSlice({
  name: 'agents',
  initialState,
  reducers: {
    agentsCleared: agentsAdapter.removeAll,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchAgents.pending, (state) => {
        state.status = 'loading';
      })
      .addCase(fetchAgents.fulfilled, (state, action) => {
        const email = action.meta.arg.email;
        const filtered = action.payload.agents.filter(
          (agent) => agent.email === email,
        );
        agentsAdapter.setAll(state, filtered);
        state.status = 'idle';
      })
      .addCase(fetchAgent.fulfilled, (state, action) => {
        agentsAdapter.setOne(state, action.payload);
      })

      .addCase(editArtificialAssistant.fulfilled, (state, action) => {
        const agent = action.payload;
        agentsAdapter.setOne(state, agent);
      })
      .addCase(editArtificialEvaluator.fulfilled, (state, action) => {
        const agent = action.payload;
        agentsAdapter.setOne(state, agent);
      })
      .addCase(editArtificialParticipant.fulfilled, (state, action) => {
        const agent = action.payload;
        agentsAdapter.setOne(state, agent);
      })
      .addCase(editHumanAssistant.fulfilled, (state, action) => {
        const agent = action.payload;
        agentsAdapter.setOne(state, agent);
      })
      .addCase(editHumanParticipant.fulfilled, (state, action) => {
        const agent = action.payload;
        agentsAdapter.setOne(state, agent);
      })
      .addCase(saveNewArtificialAssistant.fulfilled, (state, action) => {
        const agent = action.payload;
        agentsAdapter.addOne(state, agent);
      })
      .addCase(saveNewArtificialParticipant.fulfilled, (state, action) => {
        const agent = action.payload;
        agentsAdapter.addOne(state, agent);
      })
      .addCase(saveNewArtificialEvaluator.fulfilled, (state, action) => {
        const agent = action.payload;
        agentsAdapter.addOne(state, agent);
      })
      .addCase(saveNewHumanAssistant.fulfilled, (state, action) => {
        const agent = action.payload;
        agentsAdapter.addOne(state, agent);
      })
      .addCase(saveNewHumanParticipant.fulfilled, (state, action) => {
        const agent = action.payload;
        agentsAdapter.addOne(state, agent);
      })
      .addCase(deleteAgent.fulfilled, agentsAdapter.removeOne)
      .addMatcher(isRejected(fetchAgents), (state) => {
        state.status = 'failed';
      });
  },
});

export const { agentsCleared } = agentsSlice.actions;

export default agentsSlice.reducer;

export const { selectAll: selectAgents, selectById: selectAgentById } =
  agentsAdapter.getSelectors((state) => state.agents);

export const selectAssistants = createSelector(selectAgents, (agents) =>
  agents.filter((agent) => {
    return (
      agent.type === 'ArtificialAssistant' || agent.type === 'HumanAssistant'
    );
  }),
);

export const selectEvaluators = createSelector(selectAgents, (agents) =>
  agents.filter((agent) => {
    return (
      agent.type === 'ArtificialEvaluator' || agent.type === 'HumanEvaluator'
    );
  }),
);

export const selectParticipants = createSelector(selectAgents, (agents) =>
  agents.filter((agent) => {
    return (
      agent.type === 'ArtificialParticipant' ||
      agent.type === 'HumanParticipant'
    );
  }),
);

export const selectArtificialAssistants = createSelector(
  selectAgents,
  (agents) =>
    agents.filter((agent) => {
      return agent.type === 'ArtificialAssistant';
    }),
);

export const selectArtificialEvaluators = createSelector(
  selectAgents,
  (agents) =>
    agents.filter((agent) => {
      return agent.type === 'ArtificialEvaluator';
    }),
);

export const selectArtificialParticipants = createSelector(
  selectAgents,
  (agents) =>
    agents.filter((agent) => {
      return agent.type === 'ArtificialParticipant';
    }),
);

export const selectHumanAssistants = createSelector(selectAgents, (agents) =>
  agents.filter((agent) => {
    return agent.type === 'HumanAssistant';
  }),
);

export const selectHumanParticipants = createSelector(selectAgents, (agents) =>
  agents.filter((agent) => {
    return agent.type === 'HumanParticipant';
  }),
);
