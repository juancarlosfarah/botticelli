// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { Link as RouterLink } from 'react-router-dom';

import Box from '@mui/joy/Box';
import Button from '@mui/joy/Button';
import Option from '@mui/joy/Option';
import Select from '@mui/joy/Select';
import Typography from '@mui/joy/Typography';

import { AppDispatch, RootState } from '@renderer/store';
import Language from '@shared/enums/Language';
import { describeModelSettings } from '@shared/llm/providers';
import { whitelistKeys, whitelistMap } from '@shared/locales/whitelist';

import LoadedPage from '../common/LoadedPage';
import CustomBreadcrumbs from '../layout/CustomBreadcrumbs';
import { useResearcher } from '../user/useResearcher';
import {
  chooseLanguage,
  fetchSettings,
  selectSettingByEmail,
} from './SettingsSlice';

const Settings = (): ReactElement => {
  const { t, i18n } = useTranslation();
  const dispatch = useDispatch<AppDispatch>();

  const currentUser = useResearcher();

  const setting = useSelector((state: RootState) =>
    selectSettingByEmail(state, currentUser),
  );

  const handleLanguageChange = (
    _: unknown,
    language: Language | null,
  ): void => {
    // one of the options: nothing can clear the field
    dispatch(chooseLanguage(language as Language));
  };

  return (
    <LoadedPage load={fetchSettings}>
      <CustomBreadcrumbs />

      <Box
        sx={{
          display: 'flex',
          my: 1,
          gap: 1,
          flexDirection: 'row',
          alignItems: 'end',
          flexWrap: 'wrap',
          justifyContent: 'end',
        }}
      >
        <Button color="primary" to="/settings/edit" component={RouterLink}>
          {t('Edit')}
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
        <Typography level="h2">{t('Settings')}</Typography>
      </Box>

      <Typography level="title-md">{t('User')}</Typography>
      <Typography>{currentUser}</Typography>

      <Typography level="title-md" sx={{ mt: 2 }}>
        {t('Language')}
      </Typography>
      <Select
        size="sm"
        value={i18n.language as Language}
        onChange={handleLanguageChange}
        sx={{ mt: 1, maxWidth: 200 }}
      >
        {whitelistKeys.map((language) => (
          <Option key={language} value={language}>
            {whitelistMap[language]}
          </Option>
        ))}
      </Select>

      <Typography level="title-md" sx={{ mt: 2 }}>
        {t('Default language model')}
      </Typography>
      <Typography>
        {setting?.defaultModel
          ? describeModelSettings(setting.defaultModel)
          : t('Not set (new agents start with OpenAI)')}
      </Typography>

      <Typography level="title-md" sx={{ mt: 2 }}>
        {t('Language model providers')}
      </Typography>
      <Typography>
        {t('API keys are encrypted and kept on this computer.')}
      </Typography>
      <Button
        size="sm"
        sx={{ mt: 1 }}
        component={RouterLink}
        to="/settings/language-models"
      >
        {t('Manage API keys')}
      </Button>

      <Typography level="title-md" sx={{ mt: 2 }}>
        {t('Voice input and updates')}
      </Typography>
      <Typography>
        {t(
          'The speech recognition model, and whether Botticelli checks for new versions.',
        )}
      </Typography>
      <Button size="sm" sx={{ mt: 1 }} component={RouterLink} to="/setup">
        {t('Set up Botticelli')}
      </Button>
    </LoadedPage>
  );
};

export default Settings;
