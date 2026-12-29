// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';

import { Button } from '@mui/joy';
import Box from '@mui/joy/Box';
import Typography from '@mui/joy/Typography';

import log from 'electron-log/renderer';
import capitalize from 'lodash.capitalize';

import { AppDispatch, RootState } from '../../store';
import { useRouteIds } from '../../utils/routeIds';
import CustomBreadcrumbs from '../layout/CustomBreadcrumbs';
import {
  fetchExchangeTemplate,
  selectExchangeTemplateById,
} from './ExchangeTemplatesSlice';
import TriggerConditions from './TriggerConditions';

export default function ExchangeTemplate(): ReactElement {
  const { exchangeTemplateId } = useRouteIds<'exchangeTemplateId'>();
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { t } = useTranslation();

  useEffect(() => {
    const query = { id: exchangeTemplateId };
    log.debug(`fetching exchangeTemplate ${exchangeTemplateId}`);
    dispatch(fetchExchangeTemplate(query));
  }, [exchangeTemplateId]);

  const exchangeTemplate = useSelector((state: RootState) =>
    selectExchangeTemplateById(state, exchangeTemplateId),
  );

  if (!exchangeTemplate) {
    return <div>{t('Exchange Template Not Found')}</div>;
  }

  return (
    <>
      <Box
        sx={{
          display: 'flex',
          my: 1,
        }}
      >
        <Button
          color="neutral"
          onClick={() => navigate('/exchanges/templates')}
        >
          {t('Back')}
        </Button>
      </Box>

      <CustomBreadcrumbs />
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
        <Typography level="h2">{t('Exchange Template')}</Typography>
      </Box>

      <Typography sx={{}} level="title-md">
        {t('Name')}
      </Typography>
      <Typography>{exchangeTemplate.name}</Typography>

      <Typography sx={{ mt: 1 }} level="title-md">
        {t('Description')}
      </Typography>
      <Typography>{exchangeTemplate.description}</Typography>

      <Typography sx={{ mt: 1 }} level="title-md">
        {t('Exchange prompt')}
      </Typography>
      <Typography sx={{ whiteSpace: 'pre-wrap' }}>
        {exchangeTemplate.instructions || '—'}
      </Typography>

      <Typography sx={{ mt: 1 }} level="title-md">
        {t('Cue')}
      </Typography>
      <Typography>{exchangeTemplate.cue}</Typography>

      <Typography sx={{ mt: 1 }} level="title-md">
        {t('Input Type')}
      </Typography>
      <Typography>{t(capitalize(exchangeTemplate.inputType))}</Typography>

      <Typography sx={{ mt: 1 }} level="title-md">
        {t('Interviewer')}
      </Typography>
      <Typography>{exchangeTemplate?.assistant?.name || '—'}</Typography>

      <TriggerConditions of={exchangeTemplate} />

      <Typography sx={{ mt: 1 }} level="title-md">
        {t('Instructions On Complete')}
      </Typography>
      <Typography>
        {exchangeTemplate.participantInstructionsOnComplete}
      </Typography>
    </>
  );
}
