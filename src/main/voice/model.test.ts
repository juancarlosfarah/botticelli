// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { createHash } from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { ReadableStream } from 'stream/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { WHISPER_MODEL, downloadVerified } from './model';

/** How many bytes the disk still has room for. */
const disk = vi.hoisted(() => ({ room: Infinity }));

vi.mock('fs', async (importOriginal) => {
  const real = await importOriginal<typeof fs>();
  const createWriteStream = (file: string): fs.WriteStream => {
    const out = real.createWriteStream(file);
    const write = out._write.bind(out);
    out._writev = undefined;
    out._write = (chunk, encoding, callback): void => {
      disk.room -= chunk.length;
      if (disk.room >= 0) write(chunk, encoding, callback);
      else callback(new Error('ENOSPC: no space left on device, write'));
    };
    return out;
  };
  return { ...real, createWriteStream };
});

const bytes = new TextEncoder().encode('a small stand-in for the model');
const sha256 = createHash('sha256').update(bytes).digest('hex');

/** A response that streams the body in chunks of `chunk` bytes. */
const serve =
  (
    body: Uint8Array,
    { status = 200, chunk = 7, cancel = (): void => undefined } = {},
  ) =>
  async (): Promise<{
    ok: boolean;
    status: number;
    body: ReadableStream<Uint8Array>;
  }> => {
    let offset = 0;
    return {
      ok: status >= 200 && status < 300,
      status,
      body: new ReadableStream<Uint8Array>({
        pull(controller): void {
          if (offset >= body.length) {
            controller.close();
            return;
          }
          controller.enqueue(body.slice(offset, offset + chunk));
          offset += chunk;
        },
        cancel,
      }),
    };
  };

describe('downloadVerified', () => {
  let dir: string;
  let dest: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'botticelli-model-'));
    dest = path.join(dir, 'models', 'ggml-base.bin');
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('saves a file that matches its size and checksum', async () => {
    const progress: number[] = [];
    await downloadVerified({
      url: 'https://example.org/model',
      size: bytes.length,
      sha256,
      dest,
      fetch: serve(bytes),
      onProgress: ({ received, total }) => {
        expect(total).toBe(bytes.length);
        progress.push(received);
      },
    });
    expect(fs.readFileSync(dest)).toEqual(Buffer.from(bytes));
    expect(progress.at(-1)).toBe(bytes.length);
    expect(progress.length).toBeGreaterThan(1);
    expect(fs.existsSync(`${dest}.partial`)).toBe(false);
  });

  it('keeps nothing when the checksum differs', async () => {
    await expect(
      downloadVerified({
        url: 'https://example.org/model',
        size: bytes.length,
        sha256: '0'.repeat(64),
        dest,
        fetch: serve(bytes),
      }),
    ).rejects.toThrow(/checksum/);
    expect(fs.existsSync(dest)).toBe(false);
    expect(fs.existsSync(`${dest}.partial`)).toBe(false);
  });

  it('stops a download larger than expected', async () => {
    await expect(
      downloadVerified({
        url: 'https://example.org/model',
        size: 10,
        sha256,
        dest,
        fetch: serve(bytes),
      }),
    ).rejects.toThrow(/larger than expected/);
    expect(fs.readdirSync(path.dirname(dest))).toEqual([]);
  });

  it('rejects a download that stops early', async () => {
    await expect(
      downloadVerified({
        url: 'https://example.org/model',
        size: bytes.length + 1,
        sha256,
        dest,
        fetch: serve(bytes),
      }),
    ).rejects.toThrow(/stopped early/);
    expect(fs.existsSync(dest)).toBe(false);
  });

  it('ends and keeps nothing if the disk is full', async () => {
    const large = new Uint8Array(200_000);
    disk.room = 100_000;
    const cancel = vi.fn();
    await expect(
      downloadVerified({
        url: 'https://example.org/model',
        size: large.length,
        sha256,
        dest,
        fetch: serve(large, { chunk: 50_000, cancel }),
      }),
    ).rejects.toThrow(/no space left/);
    disk.room = Infinity;
    expect(fs.readdirSync(path.dirname(dest))).toEqual([]);
    // the rest is not downloaded for nothing
    expect(cancel).toHaveBeenCalled();
  });

  type Answer = ReturnType<ReturnType<typeof serve>>;
  it.each<[string, () => Answer]>([
    ['at all', (): Answer => new Promise(() => undefined)],
    [
      'after the first bytes',
      async (): Answer => ({
        ok: true,
        status: 200,
        body: new ReadableStream<Uint8Array>({
          start: (controller): void => controller.enqueue(bytes.slice(0, 7)),
        }),
      }),
    ],
  ])('gives up if nothing arrives for a minute', async (_, stall) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      let signal: AbortSignal | undefined;
      const result = downloadVerified({
        url: 'https://example.org/model',
        size: bytes.length,
        sha256,
        dest,
        fetch: (_url, init) => {
          signal = init?.signal;
          return stall();
        },
      });
      const settled = vi.fn();
      result.catch(settled);
      await vi.waitFor(() => expect(vi.getTimerCount()).toBe(1));
      // the first bytes arrive, and then nothing any more
      await new Promise((resolve) => setImmediate(resolve));
      await vi.advanceTimersByTimeAsync(59_000);
      expect(settled).not.toHaveBeenCalled();
      expect(signal?.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1_000);
      await expect(result).rejects.toThrow('nothing came for a minute');
      expect(signal?.aborted).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
    expect(fs.readdirSync(path.dirname(dest))).toEqual([]);
  });

  it('keeps nothing if the connection breaks', async () => {
    const broken = async (): ReturnType<ReturnType<typeof serve>> => ({
      ok: true,
      status: 200,
      body: new ReadableStream<Uint8Array>({
        start: (controller): void => controller.enqueue(bytes.slice(0, 7)),
        pull: (controller): void =>
          controller.error(new Error('net::ERR_CONNECTION_RESET')),
      }),
    });
    await expect(
      downloadVerified({
        url: 'https://example.org/model',
        size: bytes.length,
        sha256,
        dest,
        fetch: broken,
      }),
    ).rejects.toThrow('net::ERR_CONNECTION_RESET');
    expect(fs.readdirSync(path.dirname(dest))).toEqual([]);
  });

  it('reports HTTP errors', async () => {
    await expect(
      downloadVerified({
        url: 'https://example.org/model',
        size: bytes.length,
        sha256,
        dest,
        fetch: serve(bytes, { status: 404 }),
      }),
    ).rejects.toThrow(/HTTP 404/);
  });

  it('pins a revision of the model, not a branch', () => {
    expect(WHISPER_MODEL.url).toMatch(
      /\/resolve\/[0-9a-f]{40}\/ggml-base\.bin$/,
    );
    expect(WHISPER_MODEL.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('downloads the model that the build workflow tests', () => {
    const pins = JSON.parse(
      fs.readFileSync(
        path.resolve(__dirname, '../../../scripts/voice-tools.json'),
        'utf8',
      ),
    );
    expect(pins.model).toEqual({
      file: WHISPER_MODEL.file,
      url: WHISPER_MODEL.url,
      size: WHISPER_MODEL.size,
      sha256: WHISPER_MODEL.sha256,
    });
  });
});
