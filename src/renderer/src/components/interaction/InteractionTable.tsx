// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import * as React from 'react';
import { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { Link as RouterLink } from 'react-router-dom';

// icons
import Box from '@mui/joy/Box';
import Link from '@mui/joy/Link';
import Sheet from '@mui/joy/Sheet';
import Table from '@mui/joy/Table';
import Typography from '@mui/joy/Typography';

import _ from 'lodash';

import { Order, getComparator, stableSort } from '../../utils/sort';
import RowMenu from '../common/RowMenu';
import SelectAll from '../common/SelectAll';
import SelectRow from '../common/SelectRow';
import { deleteInteraction, selectInteractions } from './InteractionsSlice';

export default function InteractionTable(): ReactElement {
  const [order] = React.useState<Order>('desc');
  const [selected, setSelected] = React.useState<readonly string[]>([]);

  const interactions = useSelector(selectInteractions);
  const { t } = useTranslation();

  return (
    <React.Fragment>
      <Sheet
        className="OrderTableContainer"
        variant="outlined"
        sx={{
          display: { xs: 'none', sm: 'initial' },
          width: '100%',
          borderRadius: 'sm',
          flexShrink: 1,
          overflow: 'auto',
          minHeight: 0,
        }}
      >
        <Table
          aria-labelledby="tableTitle"
          stickyHeader
          hoverRow
          sx={{
            '--TableCell-headBackground':
              'var(--joy-palette-background-level1)',
            '--Table-headerUnderlineThickness': '1px',
            '--TableRow-hoverBackground':
              'var(--joy-palette-background-level1)',
            '--TableCell-paddingY': '4px',
            '--TableCell-paddingX': '8px',
            mt: 5,
          }}
        >
          <thead>
            <tr>
              <th
                style={{ width: 48, textAlign: 'center', padding: '12px 6px' }}
              >
                <SelectAll
                  entries={interactions}
                  selected={selected}
                  onSelect={setSelected}
                />
              </th>
              <th style={{ width: 100, padding: '12px 6px' }}>{t('Name')}</th>
              <th style={{ width: 100, padding: '12px 6px' }}>
                {t('Description')}
              </th>
              <th style={{ width: 100, padding: '12px 6px' }}>
                {t('Participant')}
              </th>
              <th style={{ width: 50, padding: '12px 6px' }}> </th>
            </tr>
          </thead>
          <tbody>
            {stableSort(interactions, getComparator(order, 'id')).map((row) => (
              <tr key={row.id}>
                <td style={{ textAlign: 'center', width: 120 }}>
                  <SelectRow
                    id={row.id}
                    selected={selected}
                    onSelect={setSelected}
                  />
                </td>
                <td>
                  <Typography level="body-xs">
                    {_.truncate(row.name, 25)}
                  </Typography>
                </td>
                <td>
                  <Typography level="body-xs">
                    {_.truncate(row.description, 25)}
                  </Typography>
                </td>
                <td>
                  <Typography level="body-xs">
                    {row?.participant?.name || '—'}
                  </Typography>
                </td>
                <td>
                  <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                    <Link
                      level="body-xs"
                      component={RouterLink}
                      to={`/interactions/${row.id}`}
                    >
                      {t('View')}
                    </Link>
                    <RowMenu
                      rowId={row.id}
                      name={row.name}
                      participant={row?.participant?.name || '—'}
                      alsoDeleted={t(
                        'Its Exchanges, messages and recordings will be deleted with it.',
                      )}
                      deleteHandler={deleteInteraction}
                      editPath={`/interactions/${row.id}/edit`}
                    />
                  </Box>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Sheet>
    </React.Fragment>
  );
}
