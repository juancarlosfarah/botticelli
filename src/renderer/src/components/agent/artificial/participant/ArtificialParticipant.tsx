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

import { useRouteIds } from '../../../../utils/routeIds';
import CustomBreadcrumbs from '../../../layout/CustomBreadcrumbs';
import { fetchAgent, selectAgentById } from '../../AgentsSlice';

export default function ArtificialParticipant(): ReactElement {
  const { agentId } = useRouteIds<'agentId'>();
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const navigate = useNavigate();

  useEffect(() => {
    const query = { id: agentId };
    log.debug(`fetching artificial assistant ${agentId}`);
    dispatch(fetchAgent(query));
  }, [agentId]);

  const agent = useSelector((state) => selectAgentById(state, agentId));

  if (!agent) {
    return <div>{t('Agent Not Found')}</div>;
  }

  return (
    <>
      <CustomBreadcrumbs />
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          my: 1,
          gap: 1,
        }}
      >
        <Button
          color="neutral"
          onClick={() => navigate(`/agents/artificial/participants`)}
        >
          {t('Back')}
        </Button>
        <Typography level="h2">{t('Agent')}</Typography>
      </Box>
      <Typography sx={{}} level="title-md">
        {t('Name')}
      </Typography>
      <Typography>{agent.name}</Typography>
      <Typography sx={{ mt: 1 }} level="title-md">
        {t('Description')}
      </Typography>
      <Typography>{agent.description}</Typography>
      <Typography sx={{ mt: 1 }} level="title-md">
        {t('Participant prompt')}
      </Typography>
      <Typography sx={{ whiteSpace: 'pre-wrap' }}>
        {agent.modelInstructions || '—'}
      </Typography>
    </>
  );
}
