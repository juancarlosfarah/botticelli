// SPDX-FileCopyrightText: 2025 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { whitelistKeys } from '@shared/locales/whitelist';
import i18n from 'i18next';
import resourcesToBackend from 'i18next-resources-to-backend';

i18n
  .use(
    resourcesToBackend(
      (language, namespace) =>
        import(`../../../shared/locales/${language}/${namespace}.json`),
    ),
  )
  .on('failedLoading', (lng, ns, msg) => console.error(msg))
  .init({
    // true writes every lookup to the console: for development only
    debug: false,
    fallbackLng: 'en',
    // keys are the English sentences themselves (flat files), so a colon or a
    // full stop in a sentence must not be read as a namespace or a path
    nsSeparator: false,
    keySeparator: false,
    interpolation: {
      escapeValue: false, // not needed for react as it escapes by default
    },
  });

i18n.languages = whitelistKeys;

export default i18n;
