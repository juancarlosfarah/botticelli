// SPDX-FileCopyrightText: 2025 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import i18n from 'i18next';

import en from './en/translation.json';
import fr from './fr/translation.json';
import whitelist from './whitelist';

// Translations of the menu. They are bundled with the main process, as the
// interface's are with the interface, so that nothing is read from or
// written to the disk.
i18n.init({
  resources: {
    en: { translation: en },
    fr: { translation: fr },
  },
  lng: 'en',
  fallbackLng: 'en',
  supportedLngs: whitelist.langs,
  // keys are the English sentences themselves, as in the interface
  nsSeparator: false,
  keySeparator: false,
  interpolation: { escapeValue: false },
});

export default i18n;
