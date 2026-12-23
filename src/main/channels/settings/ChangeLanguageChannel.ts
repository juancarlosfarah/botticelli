// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { CHANGE_LANGUAGE_CHANNEL } from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import i18nextMainBackend from '@shared/locales/i18n.main.config';
import { isLanguage } from '@shared/locales/whitelist';
import { IpcMainEvent } from 'electron';

import { IpcChannel } from '../../interfaces/IpcChannel';

/** The interface is in another language now, and the menu follows. */
export class ChangeLanguageChannel implements IpcChannel {
  getName(): string {
    return CHANGE_LANGUAGE_CHANNEL;
  }

  async handle(
    event: IpcMainEvent,
    { responseChannel, params }: IpcRequest<{ language: string }>,
  ): Promise<void> {
    const language = params?.language;
    if (isLanguage(language) && language !== i18nextMainBackend.language) {
      await i18nextMainBackend.changeLanguage(language);
    }
    event.sender.send(responseChannel ?? `${this.getName()}:response`, {
      language: i18nextMainBackend.language,
    });
  }
}
