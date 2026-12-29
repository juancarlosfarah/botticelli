// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { DELETE_ONE_ARTIFICIAL_PARTICIPANT_CHANNEL } from '../../../../../shared/channels';
import { ArtificialParticipant } from '../../../../entity/ArtificialParticipant';
import { DeleteOneChannel } from '../../../common/DeleteOneChannel';
import { PARTICIPATIONS } from '../../DeleteAgentChannel';

export class DeleteOneArtificialParticipantChannel extends DeleteOneChannel {
  constructor() {
    super({
      name: DELETE_ONE_ARTIFICIAL_PARTICIPANT_CHANNEL,
      entity: ArtificialParticipant,
      usedBy: PARTICIPATIONS,
    });
  }
}
