// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement } from 'react';

import { Checkbox } from '@mui/joy';

type SelectRowProps = {
  id: string;
  /** The ids of the entries that are selected. */
  selected: readonly string[];
  onSelect: (ids: string[]) => void;
};

/** The box at the start of a row, which selects the entry. */
export default function SelectRow({
  id,
  selected,
  onSelect,
}: SelectRowProps): ReactElement {
  const isSelected = selected.includes(id);

  return (
    <Checkbox
      size="sm"
      checked={isSelected}
      color={isSelected ? 'primary' : undefined}
      onChange={(): void =>
        onSelect(
          isSelected
            ? selected.filter((other) => other !== id)
            : [...selected, id],
        )
      }
      slotProps={{ checkbox: { sx: { textAlign: 'left' } } }}
      sx={{ verticalAlign: 'text-bottom' }}
    />
  );
}
