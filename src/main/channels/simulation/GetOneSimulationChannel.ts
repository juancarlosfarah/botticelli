// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { GET_ONE_SIMULATION_CHANNEL } from '@shared/channels';

import { Simulation } from '../../entity/Simulation';
import { GetOneChannel } from '../common/GetOneChannel';

export class GetOneSimulationChannel extends GetOneChannel<Simulation> {
  constructor() {
    super({
      name: GET_ONE_SIMULATION_CHANNEL,
      entity: Simulation,
      relations: {
        participants: true,
        interactionTemplates: { interactionTemplate: true },
        interactions: { participant: true, exchanges: true },
      },
      inParts: true,
    });
  }
}
