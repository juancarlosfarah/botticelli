// SPDX-FileCopyrightText: 2024 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { DELETE_ONE_SIMULATION_CHANNEL } from '@shared/channels';

import { Simulation } from '../../entity/Simulation';
import { DeleteOneChannel } from '../common/DeleteOneChannel';

export class DeleteOneSimulationChannel extends DeleteOneChannel {
  constructor() {
    super({
      name: DELETE_ONE_SIMULATION_CHANNEL,
      entity: Simulation,
    });
  }
}
