// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ArtificialAssistant } from '@main/entity/ArtificialAssistant';
import { GET_MANY_ARTIFICIAL_ASSISTANTS_CHANNEL } from '@shared/channels';

import { GetManyChannel } from '../../../common/GetManyChannel';

export class GetManyArtificialAssistantsChannel extends GetManyChannel<ArtificialAssistant> {
  constructor() {
    super({
      name: GET_MANY_ARTIFICIAL_ASSISTANTS_CHANNEL,
      entity: ArtificialAssistant,
      list: 'agents',
    });
  }
}
