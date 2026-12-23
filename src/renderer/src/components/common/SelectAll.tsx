// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement } from 'react';

import { Checkbox } from '@mui/joy';

type SelectAllProps = {
  /** The entries of the list. */
  entries: { id: string }[];
  /** The ids of those that are selected. */
  selected: readonly string[];
  onSelect: (ids: string[]) => void;
};

/** The box at the top of a list, which selects all of its entries or none. */
export default function SelectAll({
  entries,
  selected,
  onSelect,
}: SelectAllProps): ReactElement {
  const count = entries.filter(({ id }) => selected.includes(id)).length;
  const isEverything = count > 0 && count === entries.length;

  return (
    <Checkbox
      size="sm"
      indeterminate={count > 0 && !isEverything}
      checked={isEverything}
      onChange={(event): void =>
        onSelect(event.target.checked ? entries.map(({ id }) => id) : [])
      }
      color={count > 0 ? 'primary' : undefined}
      sx={{ verticalAlign: 'text-bottom' }}
    />
  );
}
