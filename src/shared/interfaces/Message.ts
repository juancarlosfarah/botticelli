// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import InputType from '../enums/InputType';
import { GenerationRecord } from '../quiet/generation';
import Agent from './Agent';
import { KeyPressData } from './Event';

export interface Message {
  id: string;
  content: string;
  sender: Agent;
  audioBlobs?: Blob[];
  /** Provider, model, parameters and prompt layers of a generated message. */
  generation?: GenerationRecord | null;
  updatedAt: string;
  createdAt: string;
}

// refers to the redux handler
export type GenerateResponseParams = {
  exchangeId: string;
  interactionId: string;
};

// refers to the electron handler
export type GenerateResponseHandlerParams = {
  exchangeId: string;
};

// refers to the redux handler
export type PostOneMessageParams = {
  interactionId: string;
  exchangeId: string;
  content: string;
  sender: { id: string; type: 'user' | 'agent' };
  inputType: InputType;
  evaluate: boolean;
  keyPressEvents?: KeyPressData[];
};

// refers to the electron handler
export type PostOneMessageHandlerParams = {
  exchangeId: string;
  content: string;
  sender: {
    id: string;
    type: 'user' | 'agent';
  };
  inputType: InputType;
};

export type GetManyMessagesParams = {
  exchangeId: string;
};

export type DeleteOneMessageParams = {
  id: string;
};

export type DeleteOneMessageHandlerParams = string;

export type DeleteOneMessageResponse = string;

export type GetManyMessagesResponse = Message[];

// there is no Question in an Exchange without an Interviewer
export type GenerateResponseResponse = Message | null;

// what the main process says after it has stored a Question
export type MessagesChanged = {
  exchangeId: string;
  messageId: string;
};

export type MessageType = Message;
