// SPDX-FileCopyrightText: 2024 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router-dom';

import Button from '@mui/joy/Button';

import LoadedPage from '../common/LoadedPage';
import SimulationList from './SimulationList.tsx';
import SimulationTable from './SimulationTable.tsx';
import { fetchSimulations } from './SimulationsSlice';

export default function Simulations(): JSX.Element {
  const { t } = useTranslation();

  return (
    <LoadedPage load={fetchSimulations}>
      <Button color="primary" to="/simulations/new" component={RouterLink}>
        {t('New Simulation')}
      </Button>
      <SimulationTable />
      <SimulationList />
    </LoadedPage>
  );
}
