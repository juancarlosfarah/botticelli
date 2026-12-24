// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router-dom';

import Button from '@mui/joy/Button';

import LoadedPage from '../common/LoadedPage';
import InteractionTemplateList from './InteractionTemplateList.tsx';
import InteractionTemplateTable from './InteractionTemplateTable.tsx';
import { fetchInteractionTemplates } from './InteractionTemplatesSlice';

export default function InteractionTemplates(): JSX.Element {
  const { t } = useTranslation();

  return (
    <LoadedPage load={fetchInteractionTemplates}>
      <Button
        color="primary"
        to="/interactions/templates/new"
        component={RouterLink}
      >
        {t('New Interaction Template')}
      </Button>
      <InteractionTemplateTable />
      <InteractionTemplateList />
    </LoadedPage>
  );
}
