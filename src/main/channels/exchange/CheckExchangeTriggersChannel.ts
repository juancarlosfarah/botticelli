// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { CHECK_EXCHANGE_TRIGGERS_CHANNEL } from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';

import { IpcChannel } from '../../interfaces/IpcChannel';
import {
  completeExchange,
  firedCountOrTime,
  loadExchange,
  loadMessages,
} from '../../quiet/exchangeService';

export type CheckExchangeTriggersParams = { id: string };

/**
 * Re-checks the reply-count and elapsed-time conditions of an Exchange's
 * Trigger outside of a conversational turn: the chat calls it when a time
 * condition falls due while the participant is idle, and after a reply to a
 * rating item, which does not ask the Interviewer for a Question.
 */
export class CheckExchangeTriggersChannel implements IpcChannel {
  getName(): string {
    return CHECK_EXCHANGE_TRIGGERS_CHANNEL;
  }

  async handle(
    event: IpcMainEvent,
    request: IpcRequest<CheckExchangeTriggersParams>,
  ): Promise<void> {
    const responseChannel =
      request.responseChannel || `${this.getName()}:response`;

    const id = request?.params?.id;
    const exchange = id ? await loadExchange(id) : null;
    if (!exchange) {
      event.sender.send(responseChannel, { error: 'Exchange not found' });
      return;
    }

    if (!exchange.completed) {
      const fired = firedCountOrTime(exchange, await loadMessages(exchange.id));
      if (fired) {
        log.debug(`exchange ${exchange.id}: ${fired} trigger fired`);
        await completeExchange(exchange, fired);
      }
    }

    const updated = await loadExchange(exchange.id);
    event.sender.send(responseChannel, instanceToPlain(updated));
  }
}
