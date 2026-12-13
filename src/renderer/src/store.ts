// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { combineReducers, configureStore } from '@reduxjs/toolkit';
import {
  PersistedState,
  Persistor,
  createMigrate,
  persistReducer,
  persistStore,
} from 'redux-persist';
import storage from 'redux-persist/lib/storage';

import audiosReducer from './components/Messages/AudiosSlice';
import messagesReducer from './components/Messages/MessagesSlice';
import agentsReducer from './components/agent/AgentsSlice';
import exchangeTemplatesReducer from './components/exchange/ExchangeTemplatesSlice';
import exchangesReducer from './components/exchange/ExchangesSlice';
import experimentsReducer from './components/experiment/ExperimentsSlice';
import interactionTemplatesReducer from './components/interaction/InteractionTemplatesSlice';
import interactionsReducer from './components/interaction/InteractionsSlice';
import settingsReducer from './components/settings/SettingsSlice';
import simulationsReducer from './components/simulation/SimulationsSlice';
import triggersReducer from './components/trigger/TriggersSlice';
import userReducer from './components/user/UsersSlice';

// Per-slice persistence config for user
const userPersistConfig = {
  key: 'user',
  storage,
  whitelist: ['currentUser'],
};

const rootReducer = combineReducers({
  exchanges: exchangesReducer,
  exchangeTemplates: exchangeTemplatesReducer,
  messages: messagesReducer,
  agents: agentsReducer,
  triggers: triggersReducer,
  interactions: interactionsReducer,
  interactionTemplates: interactionTemplatesReducer,
  experiments: experimentsReducer,
  simulations: simulationsReducer,
  audios: audiosReducer,
  settings: settingsReducer,
  user: persistReducer(userPersistConfig, userReducer),
});

// Removes fields that earlier versions persisted in settings, including the
// API key, which was stored in plain text.
const REMOVED_SETTING_FIELDS = ['apiKey', 'modelProvider', 'model'];
const migrations = {
  1: (state: PersistedState): PersistedState => {
    const settings = (state as { settings?: { entities?: object } })?.settings;
    for (const entity of Object.values(settings?.entities ?? {})) {
      for (const field of REMOVED_SETTING_FIELDS) {
        delete (entity as Record<string, unknown>)[field];
      }
    }
    return state;
  },
};

//Root-level persist config
const persistConfig = {
  key: 'root',
  version: 1,
  storage,
  whitelist: ['settings'],
  migrate: createMigrate(migrations),
};

const persistedReducer = persistReducer(persistConfig, rootReducer);

// define a top-level state field named `key`, handled by `value`

export const store = configureStore({
  reducer: persistedReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: ['persist/PERSIST', 'persist/REHYDRATE'],
      },
    }),
});

export const persistor: Persistor = persistStore(store);

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
export default store;
