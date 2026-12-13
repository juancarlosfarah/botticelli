// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import Agent from './Agent';
import ExperimentInteractionTemplate from './ExperimentInteractionTemplate';
import Interaction from './Interaction';

type Experiment = {
  id: string;
  description: string;
  name: string;
  /** Experiment prompt (QuIET prompt layer). */
  modelInstructions: string;
  interactions: Interaction[];
  interactionTemplates: ExperimentInteractionTemplate[];
  participants: Agent[];
  email: string;
};

export type PostOneExperimentParams = {
  description: string;
  name: string;
  modelInstructions?: string;
  email: string;
  // ids
  interactionTemplates: string[];
  participants: string[];
};

export type GetOneExperimentQuery = {
  query: {
    id: string;
  };
};

export type PatchOneExperimentParams = {
  id: string;
  name?: string;
  description?: string;
  modelInstructions?: string;
};

export default Experiment;
