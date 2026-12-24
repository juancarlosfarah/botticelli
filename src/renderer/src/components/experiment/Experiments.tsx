// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router-dom';

import Box from '@mui/joy/Box';
import Button from '@mui/joy/Button';

import LoadedPage from '../common/LoadedPage';
import { ImportExperimentButtons } from './ExperimentFileActions';
import ExperimentList from './ExperimentList.tsx';
import ExperimentTable from './ExperimentTable.tsx';
import { fetchExperiments } from './ExperimentsSlice';

export default function Experiments(): JSX.Element {
  const { t } = useTranslation();

  return (
    <LoadedPage load={fetchExperiments}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
        <Button color="primary" to="/experiments/new" component={RouterLink}>
          {t('New Experiment')}
        </Button>
        <ImportExperimentButtons />
      </Box>
      <ExperimentTable />
      <ExperimentList />
    </LoadedPage>
  );
}
