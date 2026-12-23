// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { Agent } from '@main/entity/Agent';
import { POST_MESSAGE_CHANNEL } from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { PostOneMessageHandlerParams } from '@shared/interfaces/Message';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';

import { AppDataSource } from '../../data-source';
import { Exchange } from '../../entity/Exchange';
import { Message } from '../../entity/Message';
import { IpcChannel } from '../../interfaces/IpcChannel';
import { findOne } from '../../utils/findOne';

export class PostMessageChannel implements IpcChannel {
  getName(): string {
    return POST_MESSAGE_CHANNEL;
  }

  async handle(
    event: IpcMainEvent,
    request: IpcRequest<PostOneMessageHandlerParams>,
  ): Promise<void> {
    log.debug(`handling ${this.getName()}...`);

    if (!request.responseChannel) {
      request.responseChannel = `${this.getName()}:response`;
    }

    if (!request.params) {
      event.sender.send(request.responseChannel, {});
      return;
    }

    const { exchangeId, content, sender, inputType } = request.params;

    // do not log message content: logs may be shared in bug reports
    log.debug(`posting a message for exchange ${exchangeId}`);

    try {
      const messageRepository = AppDataSource.getRepository(Message);

      const senderAgent = await findOne(Agent, { id: sender?.id });

      if (!senderAgent) {
        log.error(`invalid sender ${sender?.id}`);
        event.sender.send(request.responseChannel, {
          error: `Invalid sender`,
        });
        return;
      }

      const exchange = await findOne(Exchange, { id: exchangeId });

      if (!exchange) {
        log.error(`Exchange not found with id: ${exchangeId}`);
        event.sender.send(request.responseChannel, {
          error: `Exchange not found with id ${exchangeId}`,
        });
        return;
      }

      const message = new Message();
      message.content = content;
      message.exchange = exchange;
      message.sender = senderAgent;
      message.inputType = inputType;
      // explicit timestamps keep millisecond precision (database defaults are per second)
      message.createdAt = new Date();

      const saved = await messageRepository.save(message);

      log.debug(`posted message ${saved?.id}`);
      event.sender.send(request.responseChannel, instanceToPlain(saved));
    } catch (error) {
      log.error(`Error posting message:`, error);
      event.sender.send(request.responseChannel, {
        error: 'Failed to save message',
        detail: error.message,
      });
    }
  }
}
