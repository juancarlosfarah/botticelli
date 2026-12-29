// SPDX-FileCopyrightText: 2024 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ChildEntity, Column, Index, ManyToOne, Relation } from 'typeorm';

import { Event } from './Event';
import { Message } from './Message';

@ChildEntity()
export class KeyPressEvent extends Event {
  @Column({ default: '' })
  key: string = '';

  /**
   * When the clock of the page that recorded the key press stood at zero, in
   * milliseconds since the Unix epoch. `timestamp` (the DOM event's
   * `timeStamp`) is relative to it, so `timeOrigin + timestamp` is the
   * absolute time of the key press. Null for events recorded before 2026.
   */
  @Column({ type: 'real', nullable: true, default: null })
  timeOrigin: number | null;

  // note: array initialization is not allowed in relations
  @Index()
  @ManyToOne(() => Message, (message) => message.keyPressEvents, {
    onDelete: 'CASCADE',
  })
  message: Relation<Message>;
}
