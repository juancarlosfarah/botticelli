// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { EntityTarget, ObjectLiteral } from 'typeorm';

import { DELETE_AGENT_CHANNEL } from '../../../shared/channels';
import { Agent } from '../../entity/Agent';
import { Experiment } from '../../entity/Experiment';
import { Simulation } from '../../entity/Simulation';
import { DeleteOneChannel } from '../common/DeleteOneChannel';

/** Those who take part would vanish from what they take part in. */
export const PARTICIPATIONS: [EntityTarget<ObjectLiteral>, string][] = [
  [Experiment, 'participants'],
  [Simulation, 'participants'],
];

export class DeleteAgentChannel extends DeleteOneChannel {
  constructor() {
    super({
      name: DELETE_AGENT_CHANNEL,
      entity: Agent,
      usedBy: PARTICIPATIONS,
    });
  }
}
