// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  createAsyncThunk,
  createEntityAdapter,
  createSelector,
  createSlice,
} from '@reduxjs/toolkit';
import { AppDispatch, RootState } from '@renderer/store';
import {
  GET_MANY_SETTINGS_CHANNEL,
  PATCH_ONE_SETTING_CHANNEL,
} from '@shared/channels';
import Language from '@shared/enums/Language';
import Setting, { PatchOneSettingParams } from '@shared/interfaces/Setting';
import { isLanguage } from '@shared/locales/whitelist';
import log from 'electron-log/renderer';

import { IpcService } from '../../services/IpcService';
import { found } from '../../services/answers';
import { showLanguage, shownLanguage } from '../../services/language';
import { selectCurrentUser, selectSessionLoggedIn } from '../user/UsersSlice';

const settingsAdapter = createEntityAdapter<Setting>({
  selectId: (setting) => setting.email,
});

const initialState = settingsAdapter.getInitialState({
  status: 'idle',
});

// thunk functions
export const fetchSettings = createAsyncThunk<
  { settings: Setting[] },
  { email: string }
>('settings/fetchSettings', async ({ email }) => {
  const response = await IpcService.send<{ settings: Setting[] }>(
    GET_MANY_SETTINGS_CHANNEL,
    { params: { email } },
  );
  return response;
});

export const editSetting = createAsyncThunk<Setting, PatchOneSettingParams>(
  'settings/editSetting',
  async (params) => {
    const response = await IpcService.send<Setting, PatchOneSettingParams>(
      PATCH_ONE_SETTING_CHANNEL,
      // the language in use is saved, too, if no other one is chosen
      { params: { ...params, language: params.language ?? shownLanguage() } },
    );
    return found(response);
  },
);

/** The language that was chosen last while nobody was signed in. */
let chosenBefore: Language | undefined;

/** Shows another language, and saves it for the researcher who is signed in. */
export const chooseLanguage =
  (language: Language) =>
  async (dispatch: AppDispatch, getState: () => RootState): Promise<void> => {
    await showLanguage(language);
    const state = getState();
    const email = selectCurrentUser(state);
    // on the login page, that is still the one who was signed in last
    if (email && selectSessionLoggedIn(state)) {
      await dispatch(editSetting({ email, language }));
    } else {
      chosenBefore = language;
    }
  };

/**
 * For whoever has just signed in, and whose settings have been fetched: saves
 * the language that was chosen on the login page, unless they have their own.
 */
export const keepLanguage =
  (email: string) =>
  async (dispatch: AppDispatch, getState: () => RootState): Promise<void> => {
    const language = chosenBefore;
    chosenBefore = undefined;
    const own = selectSettingByEmail(getState(), email)?.language;
    if (language && !isLanguage(own)) {
      await dispatch(editSetting({ email, language }));
    }
  };

// slice
const settingsSlice = createSlice({
  name: 'settings',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchSettings.pending, (state) => {
        state.status = 'loading';
      })
      .addCase(fetchSettings.fulfilled, (state, action) => {
        const email = action.meta.arg.email;
        const filtered = action.payload.settings.filter(
          (s) => s.email === email,
        );
        // replace rather than merge, so that fields removed from settings
        // (such as the old plaintext API key) do not linger in the store
        filtered.forEach((s) => settingsAdapter.setOne(state, s));
        state.status = 'idle';
      })

      .addCase(editSetting.fulfilled, (state, action) => {
        settingsAdapter.setOne(state, action.payload);
        state.status = 'idle';
      })
      .addCase(fetchSettings.rejected, (state, action) => {
        state.status = 'failed';
        log.error('Failed to fetch settings:', action.error);
      });
  },
});

export default settingsSlice.reducer;

const selectors = settingsAdapter.getSelectors<RootState>(
  (state) => state.settings,
);

export const selectAllSettings = selectors.selectAll;
export const selectSettingByEmail = (
  state: RootState,
  email: string,
): Setting | undefined => selectors.selectById(state, email);

export const selectCurrentUserSetting = createSelector(
  [selectAllSettings, selectCurrentUser],
  (settings, email) => settings.find((s) => s.email === email),
);

export const selectDefaultModel = createSelector(
  selectCurrentUserSetting,
  (setting) => setting?.defaultModel ?? null,
);
