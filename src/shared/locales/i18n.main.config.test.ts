// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import i18n from './i18n.main.config';

describe('the translations of the menu', () => {
  it('are loaded without reading files', async () => {
    expect(i18n.isInitialized).toBe(true);
    expect(i18n.t('Edit')).toBe('Edit');
    await i18n.changeLanguage('fr');
    expect(i18n.t('Edit')).toBe('Éditer');
    expect(i18n.t('Language')).toBe('Langue');
    // labels without a French translation stay in English
    expect(i18n.t('Paste and Match Style')).toBe('Paste and Match Style');
    await i18n.changeLanguage('en');
  });
});
