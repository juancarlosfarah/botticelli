// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { createHash } from 'crypto';
import { createWriteStream } from 'fs';
import { mkdir, rename, rm } from 'fs/promises';
import path from 'path';

import { WHISPER_MODEL_FILE, WHISPER_MODEL_SIZE } from './binaries';

/**
 * The Whisper model that voice input uses: OpenAI's multilingual "base" model
 * (MIT licence), converted for whisper.cpp. The address names a fixed revision
 * of the repository, and the file must match its size and SHA-256 checksum.
 */
export const WHISPER_MODEL = {
  file: WHISPER_MODEL_FILE,
  url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-base.bin',
  size: WHISPER_MODEL_SIZE,
  sha256: '60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe',
} as const;

export type DownloadProgress = { received: number; total: number };

/** The part of a response body that is read: `ReadableStream<Uint8Array>`. */
type ByteStream = {
  getReader(): {
    read(): Promise<
      { done: true; value?: undefined } | { done: false; value: Uint8Array }
    >;
    cancel(): Promise<void>;
  };
};

type FetchLike = (
  url: string,
  init?: { signal?: AbortSignal },
) => Promise<{
  ok: boolean;
  status: number;
  body: ByteStream | null;
}>;

export type DownloadOptions = {
  url: string;
  size: number;
  sha256: string;
  dest: string;
  /** `net.fetch` in the app, so system proxies apply; `fetch` in tests. */
  fetch: FetchLike;
  onProgress?: (progress: DownloadProgress) => void;
};

/** A download for which nothing arrives that long has stopped for good. */
const PATIENCE_MS = 60_000;

/**
 * Downloads a file to `<dest>.partial`, checks its size and checksum, then
 * moves it to `dest`. Nothing is left at `dest` unless the file matches.
 */
export async function downloadVerified({
  url,
  size,
  sha256,
  dest,
  fetch,
  onProgress,
}: DownloadOptions): Promise<void> {
  const connection = new AbortController();
  const patiently = async <T>(step: Promise<T>): Promise<T> => {
    let timer: NodeJS.Timeout | undefined;
    const tooLong = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error('The download stopped: nothing came for a minute.'));
        connection.abort();
      }, PATIENCE_MS);
    });
    try {
      return await Promise.race([step, tooLong]);
    } finally {
      clearTimeout(timer);
    }
  };

  await mkdir(path.dirname(dest), { recursive: true });
  const partial = `${dest}.partial`;
  const response = await patiently(fetch(url, { signal: connection.signal }));
  if (!response.ok || !response.body) {
    throw new Error(`The download failed (HTTP ${response.status}).`);
  }

  const out = createWriteStream(partial);
  const closed = new Promise<void>((resolve, reject) => {
    out.on('close', resolve);
    out.on('error', reject);
  });
  // handled below; this only keeps an early write error from going unhandled
  closed.catch(() => undefined);
  const hash = createHash('sha256');
  let received = 0;
  const reader = response.body.getReader();
  try {
    for (;;) {
      const { done, value } = await patiently(reader.read());
      if (done) break;
      received += value.byteLength;
      if (received > size) {
        throw new Error('The download is larger than expected.');
      }
      hash.update(value);
      if (!out.write(value)) {
        // if the disk is full, there is room for nothing: `closed` rejects
        const drained = new Promise((resolve) => out.once('drain', resolve));
        await Promise.race([drained, closed]);
      }
      onProgress?.({ received, total: size });
    }
    out.end();
    await closed;
    if (received !== size) {
      throw new Error(
        `The download stopped early (${received} of ${size} bytes).`,
      );
    }
    if (hash.digest('hex') !== sha256) {
      throw new Error('The downloaded file does not match its checksum.');
    }
    await rename(partial, dest);
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    out.destroy();
    await closed.catch(() => undefined);
    await rm(partial, { force: true });
    throw error;
  }
}
