// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { FC } from 'react';

import { SmartToy as BotIcon } from '@mui/icons-material';
import { Avatar } from '@mui/joy';

const ChatbotAvatar: FC = () => (
  <Avatar>
    <BotIcon htmlColor="#fff" />
  </Avatar>
);

export default ChatbotAvatar;
