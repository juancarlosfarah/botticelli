// SPDX-FileCopyrightText: 2024 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { Message } from './Message';

export type KeyPressData = {
  /** DOM `event.timeStamp`: milliseconds since `timeOrigin`. */
  timestamp: number;
  key: string;
  /** `performance.timeOrigin` (epoch milliseconds) of the recording page. */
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
