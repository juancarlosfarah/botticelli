// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { app, safeStorage } from 'electron';
import path from 'path';

import { ProviderKind } from '../../shared/llm/providers';
import { CredentialStore } from './CredentialStore';

let store: CredentialStore | null = null;

/**
 * Whether keys can be encrypted. On Linux without a keyring (GNOME Keyring,
 * KWallet), Chromium falls back to a hard-coded key, which is not encryption
 * worth the name, so that counts as unavailable.
 */
export async function secureStorageAvailable(): Promise<boolean> {
  if (!(await safeStorage.isAsyncEncryptionAvailable())) {
    return false;
  }
  // that is true even when the system gives no key. Encrypting then fails or,
  // on Linux, uses the hard-coded key, which marks what it encrypts with v10
  // (a keyring's key: v11 or v12). So encrypt something, and look
  try {
    const sample = await safeStorage.encryptStringAsync('sample');
    return !(
      process.platform === 'linux' && sample.subarray(0, 3).toString() === 'v10'
    );
  } catch {
    return false;
  }
}

/** The app's credential store, in the user-data folder. */
export function credentialStore(): CredentialStore {
  if (!store) {
    store = new CredentialStore(
      path.join(app.getPath('userData'), 'credentials.json'),
      {
        isAvailable: secureStorageAvailable,
        encrypt: (plainText) => safeStorage.encryptStringAsync(plainText),
        decrypt: (cipherText) => safeStorage.decryptStringAsync(cipherText),
      },
    );
  }
  return store;
}

// read at run time, and only when running from source, so that a key can
// never be compiled into a build
const DEVELOPMENT_KEY_VARIABLES: Record<ProviderKind, string[]> = {
  [ProviderKind.OpenAI]: ['OPENAI_API_KEY'],
  [ProviderKind.Anthropic]: ['ANTHROPIC_API_KEY'],
  [ProviderKind.Google]: ['GEMINI_API_KEY', 'GOOGLE_API_KEY'],
  [ProviderKind.OpenAICompatible]: ['OPENAI_COMPATIBLE_API_KEY'],
};

/**
 * The API key for a credential id: the saved key or, when running from
 * source (not in a packaged app), the provider's usual environment variable.
 */
export async function getApiKey(
  credentialId: string,
  provider: ProviderKind,
): Promise<string | null> {
  const saved = await credentialStore().get(credentialId);
  if (saved) {
    return saved;
  }
  if (!app.isPackaged) {
    for (const name of DEVELOPMENT_KEY_VARIABLES[provider]) {
      const value = process.env[name]?.trim();
      if (value) {
        return value;
      }
    }
  }
  return null;
}
