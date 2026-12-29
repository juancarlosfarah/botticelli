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

/**
 * What the main process says, in the language of the interface. It speaks
 * English, so a sentence with a name or a number in it is found by the words
 * around them.
 */
export function translateMessage(message: string): string {
  const texts: Record<string, string> =
    i18n.getResourceBundle(i18n.language, 'translation') ?? {};
  if (texts[message]) return texts[message];
  // the longest first: a shorter one can fit as well, but says less
  for (const text of Object.keys(texts).sort((a, b) => b.length - a.length)) {
    const parts = text.split(/{{(\w+)}}/);
    if (parts.length === 1) continue;
    const pattern = parts.map((part, i) =>
      i % 2 ? `(?<${part}>.+?)` : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    );
    const values = message.match(new RegExp(`^${pattern.join('')}$`, 's'))
      ?.groups;
    if (values) {
      return texts[text].replace(/{{(\w+)}}/g, (_place, name) =>
        translateMessage(values[name]),
      );
    }
  }
  return message;
}

/** Calls `listener` with each language that is chosen in the menu. */
export const onLanguageChosen = (
  listener: (language: Language) => void,
): (() => void) =>
  window.electron.ipcRenderer.on(LANGUAGE_CHANGED_CHANNEL, (language) =>
    listener(language as Language),
  );
