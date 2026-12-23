// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { GET_AGENT_CHANNEL } from '../../../shared/channels';
import { Agent } from '../../entity/Agent';
import { GetOneChannel } from '../common/GetOneChannel';

export class GetAgentChannel extends GetOneChannel<Agent> {
  constructor() {
    super({
      name: GET_AGENT_CHANNEL,
      entity: Agent,
    });
  }
}
