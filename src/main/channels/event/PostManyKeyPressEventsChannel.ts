// SPDX-FileCopyrightText: 2024 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { POST_MANY_KEY_PRESS_EVENTS_CHANNEL } from '@shared/channels';
import { IpcRequest } from '@shared/interfaces/IpcRequest';
import { instanceToPlain } from 'class-transformer';
import { IpcMainEvent } from 'electron';
import log from 'electron-log/main';

import { AppDataSource } from '../../data-source';
import { KeyPressEvent } from '../../entity/KeyPressEvent';
import { Message } from '../../entity/Message';
import { findOne } from '../../utils/findOne';
import { PostManyChannel } from '../common/PostManyChannel';

export class PostManyKeyPressEventsChannel extends PostManyChannel {
  constructor() {
    super({
      name: POST_MANY_KEY_PRESS_EVENTS_CHANNEL,
      entity: KeyPressEvent,
    });
  }

  async handle(event: IpcMainEvent, request: IpcRequest): Promise<void> {
    log.debug(`handling ${this.getName()}...`);

    if (!request.responseChannel) {
      request.responseChannel = `${this.getName()}:response`;
    }

    const { messageId, keyPressEvents } = request.params;

    const message = await findOne(Message, { id: messageId });
    if (!message) {
      throw new Error('Message not found');
    }

    const newKeyPressEvents = keyPressEvents.map((keyPressEvent) => {
      const newKeyPressEvent = new KeyPressEvent();
      newKeyPressEvent.key = keyPressEvent.key;
      newKeyPressEvent.timestamp = keyPressEvent.timestamp;
      newKeyPressEvent.timeOrigin =
        typeof keyPressEvent.timeOrigin === 'number'
          ? keyPressEvent.timeOrigin
          : null;
      newKeyPressEvent.message = message;
      return newKeyPressEvent;
    });

    await AppDataSource.manager.save(newKeyPressEvents);
    event.sender.send(
      request.responseChannel,
      instanceToPlain(newKeyPressEvents),
    );
  }
}
