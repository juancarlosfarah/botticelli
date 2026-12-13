// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';

import {
  Alert,
  Box,
  Button,
  Checkbox,
  DialogActions,
  DialogContent,
  DialogTitle,
  Link,
  Modal,
  ModalDialog,
  Option,
  Select,
  Stack,
  Typography,
} from '@mui/joy';

import { ImportExperimentResponse } from '@shared/interfaces/ExperimentFile';

import { AppDispatch } from '../../store';
import { fetchAgents, selectParticipants } from '../agent/AgentsSlice';
import { selectCurrentUser } from '../user/UsersSlice';
import { fetchExperiment } from './ExperimentsSlice';
import {
  addExperimentParticipants,
  exportExperiment,
  importExperiment,
  loadExampleExperiment,
} from './experimentFileApi';

type Failure = { error: string; errors?: string[] };

function FailureAlert({ failure }: { failure: Failure }): ReactElement {
  return (
    <Alert color="danger" sx={{ my: 1, alignItems: 'flex-start' }}>
      <Box>
        <Typography fontWeight="lg">{failure.error}</Typography>
        {failure.errors?.length ? (
          <Box component="ul" sx={{ my: 0.5, pl: 2.5 }}>
            {failure.errors.map((error) => (
              <Typography component="li" level="body-sm" key={error}>
                {error}
              </Typography>
            ))}
          </Box>
        ) : null}
      </Box>
    </Alert>
  );
}

/** "Import…" and "Load case-study example", for the Experiments page. */
export function ImportExperimentButtons(): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const currentUser = useSelector(selectCurrentUser);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);

  const run = async (
    action: (email: string) => Promise<ImportExperimentResponse>,
  ): Promise<void> => {
    if (!currentUser) {
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      const response = await action(currentUser);
      if (!response.ok) {
        setFailure(response);
      } else if (!response.canceled) {
        navigate(`/experiments/${response.experiment.id}`, {
          state: { importNotices: response.notices },
        });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        variant="outlined"
        disabled={busy || !currentUser}
        onClick={() => run((email) => importExperiment({ email }))}
      >
        {t('Import…')}
      </Button>
      <Button
        variant="outlined"
        disabled={busy || !currentUser}
        onClick={() =>
          run((email) =>
            loadExampleExperiment({ email, example: 'riph-case-study' }),
          )
        }
      >
        {t('Load case-study example')}
      </Button>
      {failure && (
        <Box sx={{ flexBasis: '100%' }}>
          <FailureAlert failure={failure} />
        </Box>
      )}
    </>
  );
}

/** What an import left out, shown once on the imported Experiment. */
export function ImportNotices({
  hasParticipants,
}: {
  hasParticipants: boolean;
}): ReactElement | null {
  const { t } = useTranslation();
  const location = useLocation();
  const notices: string[] | undefined = location.state?.importNotices;
  if (!notices) {
    return null;
  }
  return (
    <Alert color="success" sx={{ my: 1, alignItems: 'flex-start' }}>
      <Box>
        <Typography fontWeight="lg">{t('Experiment imported.')}</Typography>
        {notices.map((notice) => (
          <Typography level="body-sm" key={notice}>
            {notice}
          </Typography>
        ))}
        {!hasParticipants && (
          <Typography level="body-sm">
            {t(
              'Add participants below to run it. Each participant gets their own copy of its Interactions.',
            )}
          </Typography>
        )}
      </Box>
    </Alert>
  );
}

/** Saves the Experiment as a Botticelli experiment file. */
export function ExportExperimentButton({
  experimentId,
}: {
  experimentId: string;
}): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [sessions, setSessions] = useState(false);
  const [keystrokes, setKeystrokes] = useState(false);
  const [pseudonymize, setPseudonymize] = useState(true);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const handleExport = async (): Promise<void> => {
    setBusy(true);
    setFailure(null);
    setSaved(null);
    try {
      const response = await exportExperiment({
        id: experimentId,
        sessions,
        keystrokes: sessions && keystrokes,
        pseudonymize: sessions && pseudonymize,
      });
      if (!response.ok) {
        setFailure(response);
      } else if (!response.canceled) {
        setSaved(response.fileName);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        variant="outlined"
        onClick={() => {
          setSaved(null);
          setFailure(null);
          setOpen(true);
        }}
      >
        {t('Export…')}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)}>
        <ModalDialog sx={{ maxWidth: 520 }}>
          <DialogTitle>{t('Export experiment')}</DialogTitle>
          <DialogContent>
            <Typography level="body-sm">
              {t(
                'Saves the configuration (Interviewers, Interactions, Exchanges, Triggers and every prompt) as one JSON file that Botticelli can import. API keys and e-mail addresses are never included.',
              )}
            </Typography>
            <Stack spacing={1.5} sx={{ mt: 2 }}>
              <Checkbox
                label={t("Include participants' conversations")}
                checked={sessions}
                onChange={(event) => setSessions(event.target.checked)}
              />
              <Checkbox
                sx={{ ml: 3 }}
                label={t('Include keystroke timings')}
                checked={sessions && keystrokes}
                disabled={!sessions}
                onChange={(event) => setKeystrokes(event.target.checked)}
              />
              <Checkbox
                sx={{ ml: 3 }}
                label={t('Replace participant names with codes (P01, P02, …)')}
                checked={sessions && pseudonymize}
                disabled={!sessions}
                onChange={(event) => setPseudonymize(event.target.checked)}
              />
            </Stack>
            {sessions && (
              <Alert color="warning" sx={{ mt: 2 }}>
                <Typography level="body-sm">
                  {t(
                    'Messages and prompts are exported as written and may identify participants. Check the file before you share it.',
                  )}
                </Typography>
              </Alert>
            )}
            {saved && (
              <Alert color="success" sx={{ mt: 2 }}>
                {t('Saved {{fileName}}.', { fileName: saved })}
              </Alert>
            )}
            {failure && <FailureAlert failure={failure} />}
          </DialogContent>
          <DialogActions>
            <Button loading={busy} onClick={handleExport}>
              {t('Export…')}
            </Button>
            <Button
              variant="plain"
              color="neutral"
              onClick={() => setOpen(false)}
            >
              {saved ? t('Close') : t('Cancel')}
            </Button>
          </DialogActions>
        </ModalDialog>
      </Modal>
    </>
  );
}

/** Adds participants to an Experiment that already exists. */
export function AddParticipantsForm({
  experimentId,
  participantIds,
}: {
  experimentId: string;
  participantIds: string[];
}): ReactElement {
  const { t } = useTranslation();
  const dispatch = useDispatch<AppDispatch>();
  const currentUser = useSelector(selectCurrentUser);
  const participants = useSelector(selectParticipants);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);

  useEffect(() => {
    if (currentUser) {
      dispatch(fetchAgents({ email: currentUser }));
    }
  }, [dispatch, currentUser]);

  const available = useMemo(
    () => participants.filter((agent) => !participantIds.includes(agent.id)),
    [participants, participantIds],
  );

  const handleAdd = async (): Promise<void> => {
    if (!currentUser) {
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      const response = await addExperimentParticipants({
        experimentId,
        participants: selected,
        email: currentUser,
      });
      if (!response.ok) {
        setFailure(response);
      } else {
        setSelected([]);
        await dispatch(fetchExperiment({ id: experimentId }));
      }
    } finally {
      setBusy(false);
    }
  };

  if (!available.length) {
    return (
      <Typography level="body-sm" sx={{ my: 1 }}>
        {participantIds.length
          ? t('Every participant is in this Experiment.')
          : t('There are no participants yet.')}{' '}
        <Link component={RouterLink} to="/agents/human/participants/new">
          {t('Create a participant')}
        </Link>
      </Typography>
    );
  }

  return (
    <Box sx={{ my: 1 }}>
      <Stack direction="row" spacing={1} alignItems="center">
        <Select
          multiple
          placeholder={t('Add participants…')}
          value={selected}
          onChange={(_event, value) => setSelected(value)}
          sx={{ minWidth: 280 }}
          aria-label={t('Participants to add')}
        >
          {available.map((agent) => (
            <Option key={agent.id} value={agent.id}>
              {agent.name || agent.id}
            </Option>
          ))}
        </Select>
        <Button disabled={!selected.length} loading={busy} onClick={handleAdd}>
          {t('Add')}
        </Button>
      </Stack>
      {failure && <FailureAlert failure={failure} />}
    </Box>
  );
}
