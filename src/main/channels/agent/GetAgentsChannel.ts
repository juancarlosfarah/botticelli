// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { GET_AGENTS_CHANNEL } from '@shared/channels';

import { Agent } from '../../entity/Agent';
import { GetManyChannel } from '../common/GetManyChannel';

export class GetAgentsChannel extends GetManyChannel<Agent> {
  constructor() {
    super({
      name: GET_AGENTS_CHANNEL,
      entity: Agent,
      list: 'agents',
    });
  }
}
