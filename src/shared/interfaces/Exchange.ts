// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import InputType from '../enums/InputType';
import Agent from './Agent';
import ExchangeTemplate from './ExchangeTemplate';
import Interaction from './Interaction';
import { Message } from './Message';
import Trigger from './Trigger';

type Exchange = {
  id: string;
  name: string;
  description: string;
  instructions: string;
  participantInstructionsOnComplete: string;
  participantInstructionsOnHardComplete: string;
  cue: string;
  inputType: InputType;
  order: number;
  messages: Message[];
  assistant: Agent;
  interaction: Interaction;
  triggers: Trigger[];
  template: ExchangeTemplate;
  started: boolean;
  completed: boolean;
  dismissed: boolean;
  softLimit: number;
  hardLimit: number;
  /** Elapsed-time Trigger in seconds (0 = off). */
  timeLimit: number;
  /** Which Trigger condition completed the Exchange, if recorded. */
  completedBy: string | null;
  startedAt: Date;
  completedAt: Date;
  dismissedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  email: string;
};

export type ExchangeQuery = {
  id: string;
  email: string;
};

export type ExchangeResponse = Exchange;

export type ExchangesResponse = Exchange[];

export default Exchange;
