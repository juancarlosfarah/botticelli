// SPDX-FileCopyrightText: 2024 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { GET_MANY_SIMULATIONS_CHANNEL } from '@shared/channels';

import { Simulation } from '../../entity/Simulation';
import { GetManyChannel } from '../common/GetManyChannel';

export class GetManySimulationsChannel extends GetManyChannel<Simulation> {
  constructor() {
    super({
      name: GET_MANY_SIMULATIONS_CHANNEL,
      entity: Simulation,
      list: 'simulations',
      loadEagerRelations: false,
    });
  }
}
