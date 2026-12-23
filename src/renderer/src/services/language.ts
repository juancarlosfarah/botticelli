// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  CHANGE_LANGUAGE_CHANNEL,
  LANGUAGE_CHANGED_CHANNEL,
} from '@shared/channels';
import Language from '@shared/enums/Language';

import i18n from '../config/i18nResources';
import { IpcService } from './IpcService';

/** The language that the interface is in. */
export const shownLanguage = (): Language => i18n.language as Language;

/** Shows the interface in this language, and the menu too. */
export async function showLanguage(language: Language): Promise<void> {
  await i18n.changeLanguage(language);
  await IpcService.send(CHANGE_LANGUAGE_CHANNEL, { params: { language } });
}

/** Calls `listener` with another language that is chosen in the menu. */
export const onLanguageChosen = (
  listener: (language: Language) => void,
): (() => void) =>
  window.electron.ipcRenderer.on(LANGUAGE_CHANGED_CHANNEL, (language) => {
    // the menu also says so when it has followed the interface
    if (language !== shownLanguage()) listener(language as Language);
  });
