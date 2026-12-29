// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it, vi } from 'vitest';

import i18n from '../config/i18nResources';
import { translateMessage } from './language';

vi.mock('./IpcService', () => ({ IpcService: {} }));

describe('what the main process says', () => {
  beforeEach(() => i18n.changeLanguage('fr'));

  it('is found with whatever stands in the places of a text', () => {
    // each text as the main process would say it, with other words than those
    // of the text itself, and two places next to each other
    const french = i18n.getResourceBundle('fr', 'translation');
    expect(Object.keys(french).length).toBeGreaterThan(300);
    for (const [text, translated] of Object.entries<string>(french)) {
      const fill = (words: string): string =>
        words.replace(/{{(\w+)}}/g, (_place, name) => `<${name}> (1.5%)`);
      expect(translateMessage(fill(text)), text).toBe(fill(translated));
    }
  });

  it('is translated down to the reason that it gives', () => {
    expect(
      translateMessage(
        'Could not generate a response: The request to 127.0.0.1:11434 timed out after 300 s.',
      ),
    ).toBe(
      "La réponse n'a pas pu être générée : 127.0.0.1:11434 n'a pas répondu dans les 300 s.",
    );
    // the more exact one of two texts that fit
    expect(
      translateMessage(
        'example.org returned HTTP 404; check the model name and base URL: no\nsuch model',
      ),
    ).toBe(
      "example.org a répondu HTTP 404 ; vérifiez le nom du modèle et l'URL de base: no\nsuch model",
    );
  });

  it('stays as it is if there is no text for it, or in English', async () => {
    expect(translateMessage('SQLITE_FULL: database or disk is full')).toBe(
      'SQLITE_FULL: database or disk is full',
    );
    await i18n.changeLanguage('en');
    expect(translateMessage('The model returned no text.')).toBe(
      'The model returned no text.',
    );
  });

  it('stays as it is until the texts have been loaded', () => {
    const french = i18n.getResourceBundle('fr', 'translation');
    i18n.removeResourceBundle('fr', 'translation');
    expect(translateMessage('The model returned no text.')).toBe(
      'The model returned no text.',
    );
    i18n.addResourceBundle('fr', 'translation', french);
  });
});
