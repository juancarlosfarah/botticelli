// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { HumanParticipant } from '@main/entity/HumanParticipant';
import { GET_MANY_HUMAN_PARTICIPANTS_CHANNEL } from '@shared/channels';

import { GetManyChannel } from '../../../common/GetManyChannel';

export class GetManyHumanParticipantsChannel extends GetManyChannel<HumanParticipant> {
  constructor() {
    super({
      name: GET_MANY_HUMAN_PARTICIPANTS_CHANNEL,
      entity: HumanParticipant,
      list: 'agents',
    });
  }
}
