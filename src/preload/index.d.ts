// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only

/** What the preload script gives the interface (src/preload/index.ts). */
export interface BotticelliIpc {
  /** Sends a request on a channel of `@shared/channels`. */
  send(channel: string, ...args: unknown[]): void;
  /** Listens to a reply or an event; returns a function that stops. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  on(channel: string, listener: (...args: any[]) => void): () => void;
  /** Listens to the next reply or event only. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  once(channel: string, listener: (...args: any[]) => void): void;
}

declare global {
  interface Window {
    electron: { ipcRenderer: BotticelliIpc };
    languageChange?: {
      language(callback: (language: string) => void): void;
    };
  }
}
