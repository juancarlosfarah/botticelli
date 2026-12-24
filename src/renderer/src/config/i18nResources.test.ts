// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';

import i18n from './i18nResources';

const TEXT = 'Welcome to Botticelli';

describe('the texts of the interface', () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    await i18n.changeLanguage('en');
  });

  it('are loaded for a language when it is chosen', async () => {
    await i18n.changeLanguage('fr');
    expect(i18n.t(TEXT)).toBe('Bienvenue dans Botticelli');
  });

  it('stay English for a language that there is none of, and say so', async () => {
    const said = vi.spyOn(console, 'error').mockReturnValue(undefined);
    await i18n.changeLanguage('de');
    expect(i18n.t(TEXT)).toBe(TEXT);
    expect(said).toHaveBeenCalledTimes(1);
  });
});
