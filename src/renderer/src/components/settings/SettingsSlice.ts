// SPDX-FileCopyrightText: 2025 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  createAsyncThunk,
  createEntityAdapter,
  createSelector,
  createSlice,
} from '@reduxjs/toolkit';
import { RootState } from '@renderer/store';
import {
  GET_MANY_SETTINGS_CHANNEL,
  PATCH_ONE_SETTING_CHANNEL,
} from '@shared/channels';
import Setting, { PatchOneSettingParams } from '@shared/interfaces/Setting';
import log from 'electron-log/renderer';

import { IpcService } from '../../services/IpcService';
import { selectCurrentUser } from '../user/UsersSlice';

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

export const editSetting = createAsyncThunk<
  Setting,
  PatchOneSettingParams,
  { rejectValue: string }
>('settings/editSetting', async (params, { rejectWithValue }) => {
  const response = await IpcService.send<
    Setting & { error?: string },
    PatchOneSettingParams
  >(PATCH_ONE_SETTING_CHANNEL, { params });
  if (response?.error) {
    return rejectWithValue(response.error);
  }
  return response;
});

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
  (state) => state.settings || initialState,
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

export const selectLanguage = createSelector(
  selectCurrentUserSetting,
  (setting) => setting?.language ?? '',
);
