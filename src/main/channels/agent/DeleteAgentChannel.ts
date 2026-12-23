// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { DELETE_AGENT_CHANNEL } from '../../../shared/channels';
import { Agent } from '../../entity/Agent';
import { DeleteOneChannel } from '../common/DeleteOneChannel';

export class DeleteAgentChannel extends DeleteOneChannel {
  constructor() {
    super({
      name: DELETE_AGENT_CHANNEL,
      entity: Agent,
    });
  }
}
