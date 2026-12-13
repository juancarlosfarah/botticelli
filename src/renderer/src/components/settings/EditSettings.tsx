// SPDX-FileCopyrightText: 2025 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement, SyntheticEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';

import { Autocomplete, FormControl, FormHelperText, FormLabel } from '@mui/joy';
import Box from '@mui/joy/Box';
import Button from '@mui/joy/Button';
import Typography from '@mui/joy/Typography';

import { AppDispatch } from '@renderer/store';
import Language from '@shared/enums/Language';
import { LEGACY_MODEL_SETTINGS, ModelSettings } from '@shared/llm/providers';
import log from 'electron-log/renderer';
import capitalize from 'lodash.capitalize';

import CustomBreadcrumbs from '../layout/CustomBreadcrumbs';
import ModelSettingsFields from '../llm/ModelSettingsFields';
import { selectCurrentUser } from '../user/UsersSlice';
import {
  editSetting,
  fetchSettings,
  selectSettingByEmail,
} from './SettingsSlice';

export const getNativeLanguageName = (code: string): string => {
  const nativeName = new Intl.DisplayNames([code], {
    type: 'language',
    localeMatcher: 'lookup',
  }).of(code);
  return capitalize(nativeName) || code;
};
const EditSettings = (): ReactElement => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();

  const languages = Object.values(Language);

  const currentUser = useSelector(selectCurrentUser);
  if (!currentUser) return <div>Please log in !</div>;
  const settings = useSelector((state) =>
    selectSettingByEmail(state, currentUser),
  );

  const [defaultModel, setDefaultModel] = useState<ModelSettings>(
    settings?.defaultModel ?? LEGACY_MODEL_SETTINGS,
  );
  const [language, setLanguage] = useState<Language>(
    settings?.language || Language.EN,
  );

  //avoid empty values when app starts
  useEffect(() => {
    if (currentUser) {
      dispatch(fetchSettings({ email: currentUser }));
    }
  }, [currentUser]);

  useEffect(() => {
    if (settings) {
      setDefaultModel(settings.defaultModel ?? LEGACY_MODEL_SETTINGS);
      setLanguage(settings.language);
    }
  }, [settings]);

  const handleChangeLanguage = (
    event: SyntheticEvent | null,
    newValue: string | null,
  ): void => {
    if (newValue) {
      setLanguage(newValue);
    }
  };

  const handleEditSettings = async (): Promise<void> => {
    if (!currentUser) {
      log.error('No current user!');
      return;
    }

    try {
      const resultAction = await dispatch(
        editSetting({
          email: currentUser,
          defaultModel,
          language,
        }),
      );

      if (editSetting.fulfilled.match(resultAction)) {
        navigate('/settings');
      } else {
        log.error('Failed to update settings:', resultAction);
      }
    } catch (error) {
      log.error(`Error updating settings: ${error}`);
    }
  };

  const handleResetToDefaults = async (): Promise<void> => {
    if (!currentUser) {
      return;
    }
    try {
      await dispatch(
        editSetting({
          email: currentUser,
          defaultModel: null,
          language: Language.EN,
        }),
      );
      navigate('/settings');
    } catch (error) {
      log.error('Error resetting settings:', error);
    }
  };

  return (
    <>
      <CustomBreadcrumbs />
      <Box
        sx={{
          display: 'flex',
          my: 1,
          gap: 1,
          flexDirection: 'row',
          alignItems: 'end',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
        }}
      >
        <Button color="neutral" onClick={() => navigate(`/settings`)}>
          {t('Back')}
        </Button>

        <Button color="primary" onClick={handleEditSettings}>
          {t('Save')}
        </Button>
      </Box>
      <Box
        sx={{
          display: 'flex',
          my: 1,
          gap: 1,
          flexDirection: { xs: 'column', sm: 'row' },
          alignItems: { xs: 'start', sm: 'center' },
          flexWrap: 'wrap',
          justifyContent: 'space-between',
        }}
      >
        <Typography level="h2">{t('Edit Settings')}</Typography>
      </Box>

      <Typography level="title-md">{t('Default language model')}</Typography>
      <Typography level="body-sm">
        {t(
          'New Interviewers and Evaluators start with this model; each can be changed. API keys are managed under Settings → Language model providers.',
        )}
      </Typography>
      <ModelSettingsFields value={defaultModel} onChange={setDefaultModel} />

      <FormControl>
        <FormLabel>{t('Language')}</FormLabel>
        <Autocomplete
          options={languages}
          getOptionLabel={(option) => getNativeLanguageName(option)}
          value={language}
          onChange={handleChangeLanguage}
        />
        <FormHelperText>
          {t('This is the language of the Botticelli interface.')}
        </FormHelperText>
      </FormControl>

      <Button color="danger" onClick={handleResetToDefaults}>
        {t('Reset to Default Settings')}
      </Button>
    </>
  );
};

export default EditSettings;
