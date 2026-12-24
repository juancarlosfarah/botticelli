// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router-dom';

import Button from '@mui/joy/Button';

import LoadedPage from '../common/LoadedPage';
import TriggerList from './TriggerList.tsx';
import TriggerTable from './TriggerTable.tsx';
import { fetchTriggers } from './TriggersSlice';

export default function Triggers(): JSX.Element {
  const { t } = useTranslation();

  return (
    <LoadedPage load={fetchTriggers}>
      <Button color="primary" to="/triggers/new" component={RouterLink}>
        {t('New Trigger')}
      </Button>
      <TriggerTable />
      <TriggerList />
    </LoadedPage>
  );
}
