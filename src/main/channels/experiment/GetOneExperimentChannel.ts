// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { GET_ONE_EXPERIMENT_CHANNEL } from '@shared/channels';

import { Experiment } from '../../entity/Experiment';
import { GetOneChannel } from '../common/GetOneChannel';

export class GetOneExperimentChannel extends GetOneChannel<Experiment> {
  constructor() {
    super({
      name: GET_ONE_EXPERIMENT_CHANNEL,
      entity: Experiment,
      relations: {
        participants: true,
        interactionTemplates: { interactionTemplate: true },
        interactions: { participant: true, exchanges: true },
      },
      inParts: true,
    });
  }
}
