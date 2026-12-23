// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { i18n } from 'i18next';

import Language from '../enums/Language';

/** The languages of the interface, as they are called there. */
export const whitelistMap: Record<Language, string> = {
  [Language.EN]: 'English',
  [Language.FR]: 'Français',
};

export const whitelistKeys = Object.values(Language);

/** Whether the interface has this language: earlier versions saved others. */
export const isLanguage = (value: unknown): value is Language =>
  whitelistKeys.some((language) => language === value);

type LanguageMenuItem = { label: string; click: () => void };

const whitelist = (function (): {
  langs: string[];
  buildSubmenu: (i18nextMainBackend: i18n) => LanguageMenuItem[];
} {
  const keys = whitelistKeys;
  const clickFunction = function (lng: string, i18nextMainBackend: i18n) {
    return function (): void {
      // the main process rebuilds the menu and tells the interface
      // (languageChanged in src/main/index.ts)
      i18nextMainBackend.changeLanguage(lng);
    };
  };

  return {
    langs: keys,
    buildSubmenu: function (i18nextMainBackend: i18n): LanguageMenuItem[] {
      const submenu: LanguageMenuItem[] = [];

      for (const key of keys) {
        submenu.push({
          label: whitelistMap[key],
          click: clickFunction(key, i18nextMainBackend),
        });
      }

      return submenu;
    },
  };
})();

export default whitelist;
