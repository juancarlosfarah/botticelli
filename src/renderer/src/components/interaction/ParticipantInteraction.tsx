// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { Link as RouterLink } from 'react-router-dom';

import CloseIcon from '@mui/icons-material/Close';
import { Alert, Button, LinearProgress } from '@mui/joy';
import Box from '@mui/joy/Box';
import Link from '@mui/joy/Link';
import Typography from '@mui/joy/Typography';

import { AppDispatch, RootState } from '../../store';
import { useRouteIds } from '../../utils/routeIds';
import MessagesPane from '../Messages/MessagesPane';
import Markdown from '../common/Markdown';
import {
  fetchInteraction,
  selectInteractionById,
  selectInteractionStatusById,
  startInteraction,
} from './InteractionsSlice';

export default function ParticipantInteraction(): ReactElement {
  const { experimentId, participantId, interactionId } = useRouteIds<
    'experimentId' | 'participantId' | 'interactionId'
  >();
  const dispatch = useDispatch<AppDispatch>();
  const { t } = useTranslation();
  const [isRefused, setIsRefused] = useState(false);

  const interaction = useSelector((state: RootState) =>
    selectInteractionById(state, interactionId),
  );

  const status = useSelector((state: RootState) =>
    selectInteractionStatusById(state, interactionId),
  );

  useEffect(() => {
    dispatch(fetchInteraction({ id: interactionId }));
  }, [dispatch, interactionId]);

  if (!interaction) {
    if (status === 'failed') {
      return <div>{t('Interaction Not Found')}</div>;
    }

    return (
      <Box sx={{ width: '100%', mt: 2 }}>
        <LinearProgress />
      </Box>
    );
  }

  const handleStartInteraction = (): void => {
    setIsRefused(false);
    dispatch(startInteraction(interactionId))
      .unwrap()
      .catch(() => setIsRefused(true));
  };

  if (!interaction.started) {
    return (
      <>
        <Link
          underline="none"
          color="neutral"
          aria-label={t('Back')}
          component={RouterLink}
          to={`/experiments/${experimentId}`}
          sx={{ position: 'fixed', top: '1rem', right: '1rem', zIndex: 10000 }}
        >
          <CloseIcon />
        </Link>
        <Box
          sx={{
            // height: { xs: 'calc(100dvh - var(--Header-height))', lg: '100dvh' },
            display: 'flex',
            flexDirection: 'column',
            textAlign: 'center',
          }}
        >
          {interaction.participantInstructions && (
            <Typography level="title-lg" sx={{ p: 10, textAlign: 'justify' }}>
              <Markdown>{interaction.participantInstructions}</Markdown>
            </Typography>
          )}
          <Button
            size="lg"
            sx={{ mt: 3, mx: 'auto' }}
            onClick={handleStartInteraction}
          >
            {t('Start')}
          </Button>
          {isRefused && (
            <Alert variant="soft" color="danger" sx={{ m: 3 }}>
              {t(
                'That did not work. Try again, or ask the person running the study for help.',
              )}
            </Alert>
          )}
        </Box>
      </>
    );
  }

  return (
    <>
      <Link
        underline="none"
        color="neutral"
        aria-label={t('Back')}
        component={RouterLink}
        to={`/experiments/${experimentId}`}
        sx={{ position: 'fixed', top: '1rem', right: '1rem', zIndex: 10000 }}
      >
        <CloseIcon />
      </Link>
      {interaction.completed ? (
        <Box
          sx={{
            // height: { xs: 'calc(100dvh - var(--Header-height))', lg: '100dvh' },
            display: 'flex',
            flexDirection: 'column',
            textAlign: 'center',
          }}
        >
          <Typography level="title-lg">
            <Markdown>{interaction.participantInstructionsOnComplete}</Markdown>
          </Typography>
        </Box>
      ) : (
        <MessagesPane
          interactionId={interactionId}
          exchangeId={interaction.currentExchange}
          participantId={participantId}
        />
      )}
    </>
  );
}
