// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only

export const POST_ONE_EXCHANGE_CHANNEL = 'exchange:post:one';

export const GET_ONE_EXCHANGE_CHANNEL = 'exchange:get:one';
export const GET_MANY_EXCHANGES_CHANNEL = 'exchanges:get:many';
export const DELETE_ONE_EXCHANGE_CHANNEL = 'exchange:delete:one';
export const START_EXCHANGE_CHANNEL = 'exchange:start';
export const DISMISS_EXCHANGE_CHANNEL = 'exchange:dismiss';
export const COMPLETE_EXCHANGE_CHANNEL = 'exchange:complete';
export const CHECK_EXCHANGE_TRIGGERS_CHANNEL = 'exchange:triggers:check';

export const POST_MESSAGE_CHANNEL = 'message:post';
export const GET_MESSAGE_CHANNEL = 'message:get';
export const GET_MESSAGES_CHANNEL = 'messages:get';
export const DELETE_MESSAGE_CHANNEL = 'messages:delete';

export const GENERATE_RESPONSE_CHANNEL = 'response:generate';

export const GET_ONE_SETTING_CHANNEL = 'setting:get:one';
export const GET_MANY_SETTINGS_CHANNEL = 'setting:get:many';

export const PATCH_ONE_SETTING_CHANNEL = 'setting:patch:one';
export const POST_SETTING_CHANNEL = 'setting:post';

export const POST_AGENT_CHANNEL = 'agent:post';
export const GET_AGENT_CHANNEL = 'agent:get';
export const GET_AGENTS_CHANNEL = 'agents:get';
export const DELETE_AGENT_CHANNEL = 'agent:delete';

export const GET_ONE_ARTIFICIAL_ASSISTANT_CHANNEL =
  'agent:artificial:assistant:get:one';
export const POST_ONE_ARTIFICIAL_ASSISTANT_CHANNEL =
  'agent:artificial:assistant:post:one';
export const GET_MANY_ARTIFICIAL_ASSISTANTS_CHANNEL =
  'agents:artificial:assistant:get:many';
export const DELETE_ONE_ARTIFICIAL_ASSISTANT_CHANNEL =
  'agent:artificial:assistant:delete:one';
export const PATCH_ONE_ARTIFICIAL_ASSISTANT_CHANNEL =
  'agent:artificial:assistant:patch:one';
export const PATCH_ONE_ARTIFICIAL_EVALUATOR_CHANNEL =
  'agent:artificial:evaluator:patch:one';
export const PATCH_ONE_ARTIFICIAL_PARTICIPANT_CHANNEL =
  'agent:artificial:participant:patch:one';
export const PATCH_ONE_HUMAN_ASSISTANT_CHANNEL =
  'agent:human:assistant:patch:one';
export const PATCH_ONE_HUMAN_PARTICIPANT_CHANNEL =
  'agent:human:participant:patch:one';

export const GET_ONE_ARTIFICIAL_PARTICIPANT_CHANNEL =
  'agent:artificial:participant:get:one';

export const POST_ONE_ARTIFICIAL_PARTICIPANT_CHANNEL =
  'agent:artificial:participant:post:one';
export const GET_MANY_ARTIFICIAL_PARTICIPANTS_CHANNEL =
  'agents:artificial:participant:get:many';
export const DELETE_ONE_ARTIFICIAL_PARTICIPANT_CHANNEL =
  'agent:artificial:participant:delete:one';

export const GET_ONE_ARTIFICIAL_EVALUATOR_CHANNEL =
  'agent:artificial:evaluator:get:one';

export const POST_ONE_ARTIFICIAL_EVALUATOR_CHANNEL =
  'agent:artificial:evaluator:post:one';
export const GET_MANY_ARTIFICIAL_EVALUATORS_CHANNEL =
  'agents:artificial:evaluator:get:many';
export const DELETE_ONE_ARTIFICIAL_EVALUATOR_CHANNEL =
  'agent:artificial:evaluator:delete:one';

export const GET_ONE_HUMAN_ASSISTANT_CHANNEL = 'agent:human:assistant:get:one';

export const GET_ONE_HUMAN_PARTICIPANT_CHANNEL =
  'agent:human:participant:get:one';

export const GET_MANY_HUMAN_ASSISTANTS_CHANNEL =
  'agents:human:assistant:get:many';

export const GET_MANY_HUMAN_PARTICIPANTS_CHANNEL =
  'agents:human:participant:get:many';

export const POST_ONE_HUMAN_PARTICIPANT_CHANNEL =
  'agent:human:participant:post:one';

export const POST_ONE_HUMAN_ASSISTANT_CHANNEL =
  'agent:human:assistant:post:one';

// triggers
export const POST_ONE_TRIGGER_CHANNEL = 'trigger:post:one';
export const GET_MANY_TRIGGERS_CHANNEL = 'trigger:get:many';
export const DELETE_ONE_TRIGGER_CHANNEL = 'trigger:delete:one';
export const GET_ONE_TRIGGER_CHANNEL = 'trigger:get:one';
export const PATCH_ONE_TRIGGER_CHANNEL = 'trigger:patch:one';

// interactions
export const POST_ONE_INTERACTION_CHANNEL = 'interaction:post:one';
export const GET_MANY_INTERACTIONS_CHANNEL = 'interaction:get:many';
export const DELETE_ONE_INTERACTION_CHANNEL = 'interaction:delete:one';
export const GET_ONE_INTERACTION_CHANNEL = 'interaction:get:one';
export const PATCH_ONE_INTERACTION_CHANNEL = 'interaction:patch:one';

export const POST_ONE_INTERACTION_TEMPLATE_CHANNEL =
  'interaction:template:post:one';
export const GET_MANY_INTERACTION_TEMPLATES_CHANNEL =
  'interaction:template:get:many';
export const DELETE_ONE_INTERACTION_TEMPLATE_CHANNEL =
  'interaction:template:delete:one';
export const GET_ONE_INTERACTION_TEMPLATE_CHANNEL =
  'interaction:template:get:one';
export const PATCH_ONE_INTERACTION_TEMPLATE_CHANNEL =
  'interaction:template:patch:one';
export const START_INTERACTION_CHANNEL = 'interaction:start';
export const SET_CURRENT_EXCHANGE_CHANNEL = 'interaction:set:current_exchange';

// interactions
export const POST_ONE_EXPERIMENT_CHANNEL = 'experiment:post:one';
export const GET_MANY_EXPERIMENTS_CHANNEL = 'experiment:get:many';
export const DELETE_ONE_EXPERIMENT_CHANNEL = 'experiment:delete:one';
export const GET_ONE_EXPERIMENT_CHANNEL = 'experiment:get:one';
export const PATCH_ONE_EXPERIMENT_CHANNEL = 'experiment:patch:one';
export const EXPORT_EXPERIMENT_CHANNEL = 'experiment:export';
export const IMPORT_EXPERIMENT_CHANNEL = 'experiment:import';
export const LOAD_EXAMPLE_EXPERIMENT_CHANNEL = 'experiment:example:load';
export const ADD_EXPERIMENT_PARTICIPANTS_CHANNEL =
  'experiment:participants:add';

export const POST_ONE_EXCHANGE_TEMPLATE_CHANNEL = 'exchange:template:post:one';
export const PATCH_ONE_EXCHANGE_TEMPLATE_CHANNEL =
  'exchange:template:patch:one';

export const GET_ONE_EXCHANGE_TEMPLATE_CHANNEL = 'exchange:template:get:one';
export const GET_MANY_EXCHANGE_TEMPLATES_CHANNEL = 'exchange:template:get:many';
export const DELETE_ONE_EXCHANGE_TEMPLATE_CHANNEL =
  'exchange:template:delete:one';

// simulations
export const POST_ONE_SIMULATION_CHANNEL = 'simulation:post:one';
export const GET_ONE_SIMULATION_CHANNEL = 'simulation:get:one';
export const GET_MANY_SIMULATIONS_CHANNEL = 'simulation:get:many';
export const DELETE_ONE_SIMULATION_CHANNEL = 'simulation:delete:one';
export const PATCH_ONE_SIMULATION_CHANNEL = 'simulation:patch:one';

// events
export const POST_ONE_KEY_PRESS_EVENT_CHANNEL = 'event:key:press:post:one';
export const POST_MANY_KEY_PRESS_EVENTS_CHANNEL = 'event:key:press:post:many';

// audios
export const GENERATE_AUDIO_TRANSCRIPTION_CHANNEL =
  'audio:transcription:generate';
export const POST_ONE_AUDIO_CHANNEL = 'audio:post:one';
export const TRANSCRIBE_ONE_AUDIO_CHANNEL = 'audio:transcribe:one';
export const POST_AUDIOS_CHANNEL = 'audios:post:many';
export const SEND_AUDIOS_CHANNEL = 'audios:send';
export const GET_MANY_AUDIOS_CHANNEL = 'audios:get:many';
export const DELETE_ONE_AUDIO_CHANNEL = 'audio:delete:one';

// language model providers (API keys stay in the main process)
export const LLM_PROVIDERS_STATUS_CHANNEL = 'llm:providers:status';
export const SAVE_LLM_CREDENTIAL_CHANNEL = 'llm:credential:save';
export const DELETE_LLM_CREDENTIAL_CHANNEL = 'llm:credential:delete';
export const TEST_LLM_CONNECTION_CHANNEL = 'llm:connection:test';

// first-run setup: voice input and updates
export const VOICE_STATUS_CHANNEL = 'voice:status';
export const DOWNLOAD_VOICE_MODEL_CHANNEL = 'voice:model:download';
export const VOICE_MODEL_PROGRESS_CHANNEL = 'voice:model:download:progress';
export const UPDATES_STATUS_CHANNEL = 'updates:status';
export const CHECK_FOR_UPDATES_CHANNEL = 'updates:check';
export const GET_UPDATE_CHANNEL = 'updates:get';
export const INSTALL_UPDATE_CHANNEL = 'updates:install';
export const UPDATES_CHANGED_CHANNEL = 'updates:changed';
export const SET_APP_PREFERENCES_CHANNEL = 'preferences:set';

// the main process tells the interface that it has stored a Question
export const MESSAGES_CHANGED_CHANNEL = 'messages:changed';

// the main process tells the interface that the menu changed the language
export const LANGUAGE_CHANGED_CHANNEL = 'languageSignal';
