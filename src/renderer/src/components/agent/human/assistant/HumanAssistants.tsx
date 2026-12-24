// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router-dom';

import Button from '@mui/joy/Button';

import LoadedPage from '../../../common/LoadedPage';
import { fetchAgents } from '../../AgentsSlice';
import HumanAssistantTable from './HumanAssistantTable';

export default function HumanAssistants(): ReactElement {
  const { t } = useTranslation();

  return (
    <LoadedPage load={fetchAgents}>
      <Button
        color="primary"
        to="/agents/human/assistants/new"
        component={RouterLink}
      >
        {t('New Human Assistant')}
      </Button>
      <HumanAssistantTable />
    </LoadedPage>
  );
}
