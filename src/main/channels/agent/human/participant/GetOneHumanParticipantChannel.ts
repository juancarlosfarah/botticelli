// SPDX-FileCopyrightText: 2025 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { GET_ONE_HUMAN_PARTICIPANT_CHANNEL } from '@shared/channels';

import { HumanParticipant } from '../../../../entity/HumanParticipant';
import { GetOneChannel } from '../../../common/GetOneChannel';

export class GetOneHumanParticipantChannel extends GetOneChannel {
  constructor() {
    super({
      name: GET_ONE_HUMAN_PARTICIPANT_CHANNEL,
      entity: HumanParticipant,
    });
  }
}
