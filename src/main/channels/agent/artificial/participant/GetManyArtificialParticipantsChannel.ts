// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { GET_MANY_ARTIFICIAL_PARTICIPANTS_CHANNEL } from '@shared/channels';

import { ArtificialParticipant } from '../../../../entity/ArtificialParticipant';
import { GetManyChannel } from '../../../common/GetManyChannel';

export class GetManyArtificialParticipantsChannel extends GetManyChannel<ArtificialParticipant> {
  constructor() {
    super({
      name: GET_MANY_ARTIFICIAL_PARTICIPANTS_CHANNEL,
      entity: ArtificialParticipant,
      list: 'agents',
    });
  }
}
