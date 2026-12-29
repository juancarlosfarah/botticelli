// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import List from '@mui/joy/List';
import ListItem from '@mui/joy/ListItem';
import Typography from '@mui/joy/Typography';

import InputType from '@shared/enums/InputType';
import Trigger from '@shared/interfaces/Trigger';
import { repliesToComplete } from '@shared/quiet/triggers';

type Props = {
  /** An Exchange, or its template. */
  of: {
    inputType: InputType;
    softLimit: number;
    timeLimit?: number;
    hardLimit: number;
    triggers?: Trigger[];
  };
};

/** What completes an Exchange, for the pages that show one. */
export default function TriggerConditions({ of }: Props): ReactElement {
  const { timeLimit, hardLimit, triggers = [] } = of;
  const { t } = useTranslation();
  return (
    <>
      <Typography sx={{ mt: 1 }} level="title-md">
        {t('Trigger: after this many participant replies')}
      </Typography>
      <Typography>{repliesToComplete(of) || '—'}</Typography>

      <Typography sx={{ mt: 1 }} level="title-md">
        {t('Trigger: after this many seconds')}
      </Typography>
      <Typography>{timeLimit || '—'}</Typography>

      <Typography sx={{ mt: 1 }} level="title-md">
        {t('Trigger: criteria judged by a language model')}
      </Typography>
      {triggers.length ? (
        <List component="ol" marker="decimal">
          {triggers.map(({ id, name }) => (
            <ListItem key={id}>{name || '—'}</ListItem>
          ))}
        </List>
      ) : (
        <Typography>—</Typography>
      )}

      <Typography sx={{ mt: 1 }} level="title-md">
        {t('Reply limit')}
      </Typography>
      <Typography>{hardLimit || '—'}</Typography>
    </>
  );
}
