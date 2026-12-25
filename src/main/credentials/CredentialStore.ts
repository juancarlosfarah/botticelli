// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import log from 'electron-log/main';
import { promises as fs } from 'fs';
import path from 'path';

/**
 * Encryption for stored keys; in the app, Electron's safeStorage. `decrypt`
 * also says whether to encrypt the key again: the operating system's own key
 * has changed.
 */
export type Cipher = {
  isAvailable(): Promise<boolean>;
  encrypt(plainText: string): Promise<Buffer>;
  decrypt(
    cipherText: Buffer,
  ): Promise<{ result: string; shouldReEncrypt: boolean }>;
};

type StoredEntry = { value: string; updatedAt: string };
type StoredFile = { version: 1; entries: Record<string, StoredEntry> };

export class SecureStorageUnavailableError extends Error {
  constructor() {
    super(
      'Secure storage is not available on this system, so API keys cannot be saved. On Linux, install and unlock a keyring (e.g. GNOME Keyring or KWallet).',
    );
    this.name = 'SecureStorageUnavailableError';
  }
}

/**
 * API keys, encrypted with the operating system's secure storage and kept in
 * a file only the current user can read. Keys never leave the main process:
 * callers in the renderer can save, test and remove a key, and see whether
 * one is saved, but never read it back.
 */
export class CredentialStore {
  // serialises reads and writes of the file
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly file: string,
    private readonly cipher: Cipher,
  ) {}

  private exclusive<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async read(): Promise<StoredFile> {
    let raw: string;
    try {
      raw = await fs.readFile(this.file, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return { version: 1, entries: {} };
      }
      throw error;
    }
    const parsed = JSON.parse(raw);
    if (parsed?.version !== 1 || typeof parsed.entries !== 'object') {
      throw new Error('The credential file has an unknown format.');
    }
    return parsed as StoredFile;
  }

  private async write(data: StoredFile): Promise<void> {
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    const temporary = `${this.file}.${process.pid}.tmp`;
    await fs.writeFile(temporary, JSON.stringify(data, null, 2), {
      mode: 0o600,
    });
    await fs.rename(temporary, this.file);
    await fs.chmod(this.file, 0o600);
  }

  /** Encrypts a key for the file, but never without secure storage. */
  private async encrypt(secret: string): Promise<string> {
    if (!(await this.cipher.isAvailable())) {
      throw new SecureStorageUnavailableError();
    }
    return (await this.cipher.encrypt(secret)).toString('base64');
  }

  private async decrypt(entry: StoredEntry): ReturnType<Cipher['decrypt']> {
    try {
      return await this.cipher.decrypt(Buffer.from(entry.value, 'base64'));
    } catch (error) {
      // ask only now: the app finds out by encrypting something, and a key can
      // be read even if that fails
      if (!(await this.cipher.isAvailable())) {
        throw new SecureStorageUnavailableError();
      }
      throw error;
    }
  }

  /** Encrypts and saves a key, replacing any key saved under the same id. */
  set(id: string, secret: string): Promise<void> {
    return this.exclusive(async () => {
      const value = secret.trim();
      if (!value) {
        throw new Error('The API key is empty.');
      }
      const encrypted = await this.encrypt(value);
      const data = await this.read();
      data.entries[id] = {
        value: encrypted,
        updatedAt: new Date().toISOString(),
      };
      await this.write(data);
    });
  }

  /** Decrypts the key saved under an id, or returns null if there is none. */
  get(id: string): Promise<string | null> {
    return this.exclusive(async () => {
      const data = await this.read();
      const entry = data.entries[id];
      if (!entry) {
        return null;
      }
      const { result, shouldReEncrypt } = await this.decrypt(entry);
      if (shouldReEncrypt) {
        // the same key, encrypted with the operating system's new one. If that
        // fails, the key is still good, and a participant may be waiting for
        // the reply it is for: return it, and try again at the next read
        try {
          entry.value = await this.encrypt(result);
          await this.write(data);
        } catch (error) {
          // the error could quote the key
          const reason = String(error).split(result).join('[redacted]');
          log.warn(
            `[credentials] could not encrypt a saved API key again: ${reason}`,
          );
        }
      }
      return result;
    });
  }

  /** Removes the key saved under an id; returns whether there was one. */
  delete(id: string): Promise<boolean> {
    return this.exclusive(async () => {
      const data = await this.read();
      if (!(id in data.entries)) {
        return false;
      }
      delete data.entries[id];
      await this.write(data);
      return true;
    });
  }

  /** The ids of saved keys and when each was saved (never the keys). */
  list(): Promise<{ id: string; updatedAt: string }[]> {
    return this.exclusive(async () =>
      Object.entries((await this.read()).entries).map(([id, entry]) => ({
        id,
        updatedAt: entry.updatedAt,
      })),
    );
  }
}
