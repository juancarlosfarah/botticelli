// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router-dom';

import Button from '@mui/joy/Button';

import LoadedPage from '../common/LoadedPage';
import ExchangeTemplateList from './ExchangeTemplateList';
import ExchangeTemplateTable from './ExchangeTemplateTable.tsx';
import { fetchExchangeTemplates } from './ExchangeTemplatesSlice';

export default function ExchangeTemplates(): JSX.Element {
  const { t } = useTranslation();

  return (
    <LoadedPage load={fetchExchangeTemplates}>
      <Button
        color="primary"
        to="/exchanges/templates/new"
        component={RouterLink}
      >
        {t('New Exchange Template')}
      </Button>
      <ExchangeTemplateTable />
      <ExchangeTemplateList />
    </LoadedPage>
  );
}
