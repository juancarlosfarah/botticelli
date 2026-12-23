// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { DEFAULT_MODELS, ProviderKind } from '../../src/shared/llm/providers';
import { ask } from '../app/prepare';
import { Talk } from '../app/talk';
import { expect, test } from '../app/test';

/**
 * One Question from a real provider. These checks cost a little money, so the
 * suite never runs them. Nothing is sent unless you name the provider and
 * give its key, which the app then reads as a copy that runs from source
 * does. The key is not written anywhere:
 *
 *     node e2e/run.mjs --parts=build
 *     E2E_LIVE=openai OPENAI_API_KEY=… yarn playwright test --config e2e/live
 *
 * `E2E_LIVE_MODEL` names another model than the one that the app suggests. A
 * server of your own needs it, and `E2E_LIVE_BASE_URL`.
 */
const { E2E_LIVE = '', E2E_LIVE_MODEL, E2E_LIVE_BASE_URL } = process.env;

const PROVIDERS = [
  {
    provider: ProviderKind.OpenAI,
    key: 'OPENAI_API_KEY',
    host: 'api.openai.com',
  },
  {
    provider: ProviderKind.Anthropic,
    key: 'ANTHROPIC_API_KEY',
    host: 'api.anthropic.com',
  },
  {
    provider: ProviderKind.Google,
    key: 'GEMINI_API_KEY',
    host: 'generativelanguage.googleapis.com',
  },
  {
    provider: ProviderKind.OpenAICompatible,
    key: 'OPENAI_COMPATIBLE_API_KEY',
    host: new URL(E2E_LIVE_BASE_URL ?? 'http://localhost').hostname,
    baseUrl: E2E_LIVE_BASE_URL,
  },
];

for (const { provider, key, host, baseUrl } of PROVIDERS) {
  test.describe(provider, () => {
    test.skip(!E2E_LIVE.split(',').includes(provider), 'not in E2E_LIVE');
    const { [key]: apiKey = '' } = process.env;
    test.use({
      appOptions: {
        installed: false,
        env: { [key]: apiKey },
        settings: {
          live: host,
          // a copy that runs from source looks for tools for developers
          expectedHosts: ['clients2.google.com'],
        },
      },
    });

    test('answers with a Question', async ({ app }) => {
      const model = E2E_LIVE_MODEL ?? DEFAULT_MODELS[provider];
      if (provider === ProviderKind.OpenAICompatible) {
        expect(baseUrl, 'E2E_LIVE_BASE_URL').toBeTruthy();
      } else expect(apiKey, key).toBeTruthy();

      // costs nothing
      const { models } = await ask<{ models: string[] }>(
        app,
        'llm:connection:test',
        { provider, baseUrl },
      );
      expect(models).toContain(model);

      const talk = await Talk.start(app, { provider, model, baseUrl });
      const { error, content } = await talk.say('We saw a heron by the lake.');
      expect(error).toBeUndefined();
      expect(content?.trim()).toBeTruthy();
      const messages = await talk.messages();
      expect(messages).toHaveLength(3);
      expect(messages[2]).toMatchObject({
        content,
        generation: { provider, model },
      });
      console.log(`${provider}, ${model}: ${content}`);
    });
  });
}
