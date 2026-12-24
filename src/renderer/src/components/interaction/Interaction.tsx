// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { Link as RouterLink, useNavigate } from 'react-router-dom';

import { Button } from '@mui/joy';
import { LinearProgress } from '@mui/joy';
import Box from '@mui/joy/Box';
import Link from '@mui/joy/Link';
import List from '@mui/joy/List';
import ListItem from '@mui/joy/ListItem';
import Typography from '@mui/joy/Typography';

import InteractionType from '@shared/interfaces/Interaction';
import log from 'electron-log/renderer';
import _ from 'lodash';

import { AppDispatch, RootState } from '../../store';
import { useRouteIds } from '../../utils/routeIds';
import CustomBreadcrumbs from '../layout/CustomBreadcrumbs';
import {
  fetchInteraction,
  selectInteractionById,
  selectInteractionStatusById,
} from './InteractionsSlice';

export default function Interaction(): ReactElement {
  const { interactionId } = useRouteIds<'interactionId'>();
  const dispatch = useDispatch<AppDispatch>();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const status = useSelector((state: RootState) =>
    selectInteractionStatusById(state, interactionId),
  );

  const interaction: InteractionType | undefined = useSelector((state) =>
    selectInteractionById(state, interactionId),
  );

  useEffect(() => {
    const query = { id: interactionId };
    log.debug(`fetching interaction ${interactionId}`);
    dispatch(fetchInteraction(query));
  }, [interactionId]);

  if (!interaction) {
    if (status === 'loading') {
      return (
        <Box sx={{ width: '100%', mt: 2 }}>
          <LinearProgress />
        </Box>
      );
    }
    return <div>{t('Interaction Not Found')}</div>;
  }

  // the list knows an Interaction without them
  const { exchanges = [] } = interaction;

  return (
    <>
      <Box
        sx={{
          display: 'flex',
          my: 1,
        }}
      >
        <Button color="neutral" onClick={() => navigate(-1)}>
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
        <Typography level="h2">{t('Interaction')}</Typography>
      </Box>
      <Typography sx={{}} level="title-md">
        {t('Name')}
      </Typography>
      <Typography>{interaction.name}</Typography>

      <Typography sx={{ mt: 1 }} level="title-md">
        {t('Description')}
      </Typography>
      <Typography>{interaction.description}</Typography>

      <Typography sx={{ mt: 1 }} level="title-md">
        {t('Model Instructions')}
      </Typography>
      <Typography>{interaction.modelInstructions}</Typography>

      <Typography sx={{ mt: 1 }} level="title-md">
        {t('Participant Instructions')}
      </Typography>
      <Typography>{interaction.participantInstructions}</Typography>

      <Typography sx={{ mt: 1 }} level="title-md">
        {t('Experiment')}
      </Typography>
      <Typography>
        {interaction?.experiment ? (
          <Link
            level="body-md"
            component={RouterLink}
            to={`/experiments/${interaction?.experiment.id}`}
          >
            {interaction?.experiment.name}
          </Link>
        ) : (
          '—'
        )}
      </Typography>

      <Typography sx={{ mt: 1 }} level="title-md">
        {t('Exchanges')}
      </Typography>
      {exchanges.length ? (
        <List component="ol" marker="decimal">
          {_.orderBy(exchanges, 'order', 'asc').map((exchange) => (
            <ListItem key={exchange.id}>
              <Link
                level="body-md"
                component={RouterLink}
                to={`/exchanges/${exchange.id}`}
              >
                {exchange.name}
              </Link>
            </ListItem>
          ))}
        </List>
      ) : (
        <Typography>—</Typography>
      )}
    </>
  );
}
