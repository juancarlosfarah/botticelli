// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { IpcRendererEvent, contextBridge, ipcRenderer } from 'electron';

import { LANGUAGE_CHANGED_CHANNEL } from '../shared/channels';
import { canListen, canSend } from '../shared/ipc';

// This script runs in a sandbox: it may import `electron` and this
// repository's own modules, which are bundled with it, but no package.

type Listener = (...args: unknown[]) => void;

const refuse = (channel: unknown): never => {
  throw new Error(`Botticelli does not use the IPC channel "${channel}".`);
};

/**
 * The interface's only way to the main process. It sends requests on the
 * channels of `@shared/channels` and listens to their replies and to the
 * main process's events, nothing else.
 *
 * Listeners receive the message, not Electron's event, whose `sender` would
 * give the page the whole `ipcRenderer`.
 */
const ipc = {
  send(channel: string, ...args: unknown[]): void {
    if (!canSend(channel)) {
      refuse(channel);
    }
    ipcRenderer.send(channel, ...args);
  },
  /** Returns a function that removes the listener. */
  on(channel: string, listener: Listener): () => void {
    if (!canListen(channel)) {
      refuse(channel);
    }
    const forward = (_event: IpcRendererEvent, ...args: unknown[]): void =>
      listener(...args);
    ipcRenderer.on(channel, forward);
    return () => {
      ipcRenderer.removeListener(channel, forward);
    };
  },
  once(channel: string, listener: Listener): void {
    if (!canListen(channel)) {
      refuse(channel);
    }
    ipcRenderer.once(channel, (_event, ...args) => listener(...args));
  },
};

contextBridge.exposeInMainWorld('electron', { ipcRenderer: ipc });

contextBridge.exposeInMainWorld('languageChange', {
  language(callback: (language: unknown) => void): void {
    ipcRenderer.on(LANGUAGE_CHANGED_CHANNEL, (_event, language) =>
      callback(language),
    );
  },
});
