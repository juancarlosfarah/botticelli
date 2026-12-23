// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import InsertDriveFileRoundedIcon from '@mui/icons-material/InsertDriveFileRounded';
import Avatar from '@mui/joy/Avatar';
import Box from '@mui/joy/Box';
import Sheet from '@mui/joy/Sheet';
import Stack from '@mui/joy/Stack';
import Typography from '@mui/joy/Typography';

import { MessageProps } from '../../types';
import { getFormattedTime } from '../../utils/datetime';
import Markdown from '../common/Markdown';

type ChatBubbleProps = MessageProps & {
  variant: 'sent' | 'received';
  inputType?: string;
  participantId: string;
};
export default function ChatBubble({
  content,
  variant,
  timestamp,
  attachment = undefined,
  sender,
  participantId,
}: ChatBubbleProps): React.ReactElement {
  const isSent = variant === 'sent';
  const [isHovered, setIsHovered] = React.useState<boolean>(false);
  const { t, i18n } = useTranslation();

  return (
    <Box sx={{ maxWidth: '60%', minWidth: 'auto' }}>
      <Stack
        direction="row"
        justifyContent="space-between"
        spacing={2}
        sx={{ mb: 0.25 }}
      >
        <Typography level="body-xs">
          {sender?.id === participantId ? t('You') : t('bot')}
        </Typography>

        {timestamp && (
          <Typography level="body-xs">
            {getFormattedTime(timestamp, i18n.language)}
          </Typography>
        )}
      </Stack>
      {attachment ? (
        <Sheet
          variant="outlined"
          sx={{
            px: 1.75,
            py: 1.25,
            borderRadius: 'lg',
            borderTopRightRadius: isSent ? 0 : 'lg',
            borderTopLeftRadius: isSent ? 'lg' : 0,
          }}
        >
          <Stack direction="row" spacing={1.5} alignItems="center">
            <Avatar color="primary" size="lg">
              <InsertDriveFileRoundedIcon />
            </Avatar>
            <div>
              <Typography fontSize="sm">{attachment.fileName}</Typography>
              <Typography level="body-sm">{attachment.size}</Typography>
            </div>
          </Stack>
        </Sheet>
      ) : (
        <Box
          sx={{ position: 'relative' }}
          onMouseEnter={(): void => setIsHovered(true)}
          onMouseLeave={(): void => setIsHovered(false)}
        >
          <Sheet
            color={isSent ? 'primary' : 'neutral'}
            variant={isSent ? 'solid' : 'soft'}
            sx={{
              p: 1.25,
              borderRadius: 'lg',
              borderTopRightRadius: isSent ? 0 : 'lg',
              borderTopLeftRadius: isSent ? 'lg' : 0,
            }}
          >
            <Typography
              level="body-sm"
              sx={{
                color: isSent
                  ? 'var(--joy-palette-common-white)'
                  : 'var(--joy-palette-text-primary)',
              }}
            >
              <Markdown>{content}</Markdown>
            </Typography>
          </Sheet>
        </Box>
      )}
    </Box>
  );
}
