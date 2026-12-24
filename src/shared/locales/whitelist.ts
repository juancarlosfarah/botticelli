// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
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

const whitelist = {
  langs: whitelistKeys,
  /** The languages in the menu, and what happens if one is chosen there. */
  buildSubmenu: (choose: (language: Language) => void): LanguageMenuItem[] =>
    whitelistKeys.map((language) => ({
      label: whitelistMap[language],
      click: (): void => choose(language),
    })),
};

export default whitelist;
