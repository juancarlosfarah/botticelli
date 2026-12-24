// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import Box from '@mui/joy/Box';
import Sheet from '@mui/joy/Sheet';
import Stack from '@mui/joy/Stack';
import Typography from '@mui/joy/Typography';

import Markdown from '../common/Markdown';

type ChatBubbleProps = {
  content: string;
  /** Whether the participant has sent it. */
  isYou: boolean;
};

export default function ChatBubble({
  content,
  isYou,
}: ChatBubbleProps): ReactElement {
  const { t } = useTranslation();

  return (
    <Box sx={{ maxWidth: '60%', minWidth: 'auto' }}>
      <Stack direction="row" sx={{ mb: 0.25 }}>
        <Typography level="body-xs">{isYou ? t('You') : t('bot')}</Typography>
      </Stack>
      <Sheet
        color={isYou ? 'primary' : 'neutral'}
        variant={isYou ? 'solid' : 'soft'}
        sx={{
          p: 1.25,
          borderRadius: 'lg',
          borderTopRightRadius: isYou ? 0 : 'lg',
          borderTopLeftRadius: isYou ? 'lg' : 0,
        }}
      >
        <Typography
          level="body-sm"
          sx={{
            color: isYou
              ? 'var(--joy-palette-common-white)'
              : 'var(--joy-palette-text-primary)',
          }}
        >
          <Markdown>{content}</Markdown>
        </Typography>
      </Sheet>
    </Box>
  );
}
