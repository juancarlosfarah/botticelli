// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { RequestFailure } from '@shared/ipc';
import { redactSecrets } from '@shared/redact';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';

import { IpcChannel } from '../../interfaces/IpcChannel';

/**
 * Hands a request to its channel. If something goes wrong there, the interface
 * gets the reason as its answer: without one, it would wait forever.
 */
export async function handleRequest(
  channel: IpcChannel,
  event: IpcMainEvent,
  request?: Partial<IpcRequest<unknown>>,
): Promise<void> {
  const name = channel.getName();
  const responseChannel = request?.responseChannel || `${name}:response`;
  try {
    await channel.handle(event, { ...request, responseChannel });
  } catch (error) {
    // the message only: the error itself can hold what was to be stored
    const requestFailed = redactSecrets(
      error instanceof Error ? error.message : String(error),
    );
    log.error(`[ipc] ${name} failed: ${requestFailed}`);
    // the window may have been closed in the meantime
    if (!event.sender.isDestroyed()) {
      const answer: RequestFailure = { requestFailed };
      event.sender.send(responseChannel, answer);
    }
  }
}
