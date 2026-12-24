// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement } from 'react';

import Avatar, { AvatarProps } from '@mui/joy/Avatar';
import Badge from '@mui/joy/Badge';

/** The one who asks the questions, with the green dot of somebody online. */
export default function AvatarWithStatus(props: AvatarProps): ReactElement {
  return (
    <div>
      <Badge
        color="success"
        variant="solid"
        size="sm"
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        badgeInset="4px 4px"
      >
        <Avatar sx={{ p: 0.5, opacity: 0.8 }} size="lg" {...props} />
      </Badge>
    </div>
  );
}
