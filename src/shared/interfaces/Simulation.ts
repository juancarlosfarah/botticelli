// SPDX-FileCopyrightText: 2024 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import Agent from './Agent';
import Interaction from './Interaction';
import SimulationInteractionTemplate from './SimulationInteractionTemplate';

type Simulation = {
  id: string;
  description: string;
  name: string;
  interactions: Interaction[];
  interactionTemplates: SimulationInteractionTemplate[];
  participants: Agent[];
  createdAt: Date;
  updatedAt: Date;
  email: string;
};

export type PostOneSimulationParams = {
  description: string;
  name: string;
  email: string;
  // ids
  interactionTemplates: string[];
  participants: string[];
};

export type GetOneSimulationParams = {
  id: string;
};

export type DeleteOneSimulationParams = string;

export type PatchOneSimulationParams = {
  id: string;
  name?: string;
  description?: string;
};

// responses are currently simulations
export type PostOneSimulationResponse = Simulation;
export type GetOneSimulationResponse = Simulation;
export type GetManySimulationsResponse = Simulation[];
// response is a string
export type DeleteOneSimulationResponse = string;

export default Simulation;
