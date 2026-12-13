// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { ModelParameters } from '../llm/providers';
import AgentType from './AgentType';

type Agent = {
  id: string;
  type: AgentType;
  description: string;
  name: string;
  /** Participant prompt (QuIET prompt layer); used for participants only. */
  modelInstructions?: string;
  email: string;
  /** Language model of an Interviewer or Evaluator (see ModelSettings). */
  provider?: string | null;
  model?: string | null;
  parameters?: ModelParameters | null;
  baseUrl?: string | null;
};

export type PatchOneAgentParams = {
  id: string;
  name?: string;
  description?: string;
  modelInstructions?: string;
  provider?: string;
  model?: string;
  parameters?: ModelParameters;
  baseUrl?: string | null;
};

export default Agent;
