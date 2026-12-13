// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import InputType from '../enums/InputType';
import Agent from './Agent';
import Trigger from './Trigger';

type ExchangeTemplate = {
  id: string;
  name: string;
  description: string;
  instructions: string;
  participantInstructionsOnComplete: string;
  cue: string;
  inputType: InputType;
  assistant: Agent;
  triggers?: Trigger[];
  softLimit: number;
  hardLimit: number;
  /** Elapsed-time Trigger in seconds (0 = off). */
  timeLimit: number;
  email: string;
};

export type PostOneExchangeTemplateResponse = ExchangeTemplate;

export type GetOneExchangeTemplateResponse = ExchangeTemplate;

export type GetManyExchangeTemplateResponse = ExchangeTemplate[];

export type PostOneExchangeTemplateParams = {
  name: string;
  description: string;
  instructions: string;
  participantInstructionsOnComplete: string;
  assistant: string | null;
  triggers: string[];
  cue: string;
  inputType: InputType;
  softLimit?: number;
  hardLimit?: number;
  timeLimit?: number;
  email: string;
};

export type PatchOneExchangeTemplateParams = {
  id: string;
  name?: string;
  description?: string;
  instructions?: string;
  participantInstructionsOnComplete?: string;
  cue?: string;
  inputType?: InputType;
  softLimit?: number;
  hardLimit?: number;
  timeLimit?: number;
};

export type GetOneExchangeTemplateParams = {
  id: string;
};

export type DeleteOneExchangeParams = string;

export default ExchangeTemplate;
