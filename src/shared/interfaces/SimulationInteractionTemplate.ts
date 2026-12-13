// SPDX-FileCopyrightText: 2024 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import InteractionTemplate from './InteractionTemplate';
import Simulation from './Simulation';

type SimulationInteractionTemplate = {
  id: string;
  order: number;
  simulation: Simulation;
  interactionTemplate: InteractionTemplate;
  email: string;
};

export default SimulationInteractionTemplate;
