// SPDX-FileCopyrightText: 2024 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import Experiment from './Experiment';
import InteractionTemplate from './InteractionTemplate';

type ExperimentInteractionTemplate = {
  id: string;
  order: number;
  experiment: Experiment;
  interactionTemplate: InteractionTemplate;
};

export default ExperimentInteractionTemplate;
