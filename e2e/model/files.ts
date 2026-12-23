// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { type Server, type ServerResponse, createServer } from 'http';
import type { AddressInfo } from 'net';

/**
 * A web server on this computer for what the app downloads: news about
 * updates, and the model for voice input. It has no file until a test adds
 * one, so by default the app finds nothing.
 */
export class Files {
  /** The content by path, or how the request fails or is answered. */
  readonly content = new Map<
    string,
    string | Buffer | { status: number } | ((answer: ServerResponse) => void)
  >();
  /** The paths that were asked for, without what follows a question mark. */
  readonly asked: string[] = [];
  private readonly server: Server = createServer((request, response) => {
    const { pathname } = new URL(request.url ?? '/', this.url);
    this.asked.push(pathname);
    const found = this.content.get(pathname) ?? { status: 404 };
    if (typeof found === 'function') {
      found(response);
    } else if (typeof found === 'object' && 'status' in found) {
      response.writeHead(found.status).end();
    } else {
      response.writeHead(200).end(found);
    }
  });

  static async start(content: Record<string, string> = {}): Promise<Files> {
    const files = new Files();
    for (const [file, text] of Object.entries(content)) {
      files.content.set(file, text);
    }
    await new Promise<void>((resolve) => {
      files.server.listen(0, '127.0.0.1', resolve);
    });
    return files;
  }

  /** `http://127.0.0.1:<port>`, without a slash at the end. */
  get url(): string {
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  async stop(): Promise<void> {
    this.server.closeAllConnections();
    await new Promise((resolve) => this.server.close(resolve));
  }
}
