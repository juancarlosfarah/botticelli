// SPDX-FileCopyrightText: 2024 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { Message } from './Message';

export type KeyPressData = {
  /** DOM `event.timeStamp`: milliseconds since `timeOrigin`. */
  timestamp: number;
  key: string;
  /** When the recording page's clock stood at zero, in epoch milliseconds. */
  timeOrigin?: number;
};

export type KeyPressEvent = {
  timestamp: number;
  key: string;
  message: Message;
};

export type PostManyKeyPressEventsResponse = void;
export type PostManyKeyPressEventsHandleResponse = KeyPressEvent[];

export type PostManyKeyPressEventsParams = {
  messageId: string;
  keyPressEvents: KeyPressData[];
};
