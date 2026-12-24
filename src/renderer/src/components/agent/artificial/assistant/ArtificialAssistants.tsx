// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router-dom';

import Button from '@mui/joy/Button';

import LoadedPage from '../../../common/LoadedPage';
import { fetchAgents } from '../../AgentsSlice';
import ArtificialAssistantTable from './ArtificialAssistantTable';

export default function ArtificialAssistants(): ReactElement {
  const { t } = useTranslation();

  return (
    <LoadedPage load={fetchAgents}>
      <Button
        color="primary"
        to="/agents/artificial/assistants/new"
        component={RouterLink}
      >
        {t('New Artificial Assistant')}
      </Button>
      <ArtificialAssistantTable />
    </LoadedPage>
  );
}
