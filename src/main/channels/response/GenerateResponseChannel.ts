// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  GENERATE_RESPONSE_CHANNEL,
  MESSAGES_CHANGED_CHANNEL,
} from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import {
  GenerateResponseParams,
  MessagesChanged,
} from '@shared/interfaces/Message';
import { redactSecrets } from '@shared/redact';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';

import { IpcChannel } from '../../interfaces/IpcChannel';
import { Complete, complete as defaultComplete } from '../../llm/complete';
import {
  loadExchange,
  loadMessages,
  respondToParticipant,
} from '../../quiet/exchangeService';

/**
 * Runs one conversational turn of an Exchange after a participant reply:
 * checks the Exchange's Trigger and asks the Interviewer for the next
 * Question, composed from the QuIET prompt layers (Interviewer, Experiment,
 * Participant, Interaction, Exchange) and the Exchange's history.
 */
export class GenerateResponseChannel implements IpcChannel {
  constructor(private readonly complete: Complete = defaultComplete) {}

  getName(): string {
    return GENERATE_RESPONSE_CHANNEL;
  }

  async handle(
    event: IpcMainEvent,
    request: IpcRequest<GenerateResponseParams>,
  ): Promise<void> {
    log.debug(`handling ${this.getName()}...`);

    const responseChannel =
      request.responseChannel || `${this.getName()}:response`;

    const exchangeId = request?.params?.exchangeId;
    if (!exchangeId) {
      event.sender.send(responseChannel, {
        error: 'Missing exchangeId in request',
      });
      return;
    }

    const exchange = await loadExchange(exchangeId);
    if (!exchange) {
      event.sender.send(responseChannel, {
        error: `Exchange not found for ID: ${exchangeId}`,
      });
      return;
    }

    try {
      const messages = await loadMessages(exchangeId);
      const question = await respondToParticipant(
        exchange,
        messages,
        this.complete,
      );
      if (!question) {
        event.sender.send(responseChannel, null);
        return;
      }
      log.debug(`generated response: ${question.id}`);
      event.sender.send(responseChannel, instanceToPlain(question));
      // the page may have been loaded again since it asked, and then nothing
      // in it waits for the reply
      const changed: MessagesChanged = { exchangeId, messageId: question.id };
      event.sender.send(MESSAGES_CHANGED_CHANNEL, changed);
    } catch (error) {
      const message = redactSecrets(
        error instanceof Error ? error.message : String(error),
      );
      log.error(`could not generate a response: ${message}`);
      event.sender.send(responseChannel, {
        error: `Could not generate a response: ${message}`,
      });
    }
  }
}
