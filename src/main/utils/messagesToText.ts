// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import log from 'electron-log/main';

import { Message } from '../entity/Message';
import isAssistant from './isAssistant';

export const messagesToText = (messages: Message[]): string => {
  let text = '';

  messages.forEach((message) => {
    const sender = message.sender;

    if (!sender || typeof sender === 'string' || !('type' in sender)) {
      log.warn(`skipping message ${message.id}: it has no valid sender`);
      return;
    }

    const role = isAssistant(sender.type) ? 'Assistant' : 'Participant';
    text += `${role}: ${message.content}\n\n`;
  });

  return text;
};
