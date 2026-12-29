// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';

import { Autocomplete, FormControl, FormHelperText, FormLabel } from '@mui/joy';
import Alert from '@mui/joy/Alert';
import Box from '@mui/joy/Box';
import Button from '@mui/joy/Button';
import Typography from '@mui/joy/Typography';

import { shownLanguage, translateMessage } from '@renderer/services/language';
import { AppDispatch } from '@renderer/store';
import Language from '@shared/enums/Language';
import { PatchOneSettingParams } from '@shared/interfaces/Setting';
import { LEGACY_MODEL_SETTINGS, ModelSettings } from '@shared/llm/providers';
import { whitelistKeys, whitelistMap } from '@shared/locales/whitelist';

import { useGoOn } from '../../utils/useGoOn';
import CustomBreadcrumbs from '../layout/CustomBreadcrumbs';
import ModelSettingsFields from '../llm/ModelSettingsFields';
import { useResearcher } from '../user/useResearcher';
import { editSetting, selectSettingByEmail } from './SettingsSlice';

const EditSettings = (): ReactElement => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const goOn = useGoOn();
  const dispatch = useDispatch<AppDispatch>();

  const currentUser = useResearcher();
  const settings = useSelector((state) =>
    selectSettingByEmail(state, currentUser),
  );

  const [defaultModel, setDefaultModel] = useState<ModelSettings>(
    settings?.defaultModel ?? LEGACY_MODEL_SETTINGS,
  );
  // the one that the interface is in, until another one is chosen
  const [language, setLanguage] = useState<Language>();
  // why the settings were not saved
  const [problem, setProblem] = useState('');

  const save = async (
    changes: Omit<PatchOneSettingParams, 'email'>,
  ): Promise<void> => {
    try {
      await dispatch(editSetting({ email: currentUser, ...changes })).unwrap();
      goOn('/settings');
    } catch (error) {
      setProblem((error as Error).message);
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

        <Button
          color="primary"
          onClick={() => save({ defaultModel, language })}
        >
          {t('Save')}
        </Button>
      </Box>
      {problem && <Alert color="danger">{translateMessage(problem)}</Alert>}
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
          options={whitelistKeys}
          getOptionLabel={(option) => whitelistMap[option]}
          value={language ?? shownLanguage()}
          onChange={(_event, option) => option && setLanguage(option)}
        />
        <FormHelperText>
          {t('This is the language of the Botticelli interface.')}
        </FormHelperText>
      </FormControl>

      <Button
        color="danger"
        onClick={() => save({ defaultModel: null, language: Language.EN })}
      >
        {t('Reset to Default Settings')}
      </Button>
    </>
  );
};

export default EditSettings;
