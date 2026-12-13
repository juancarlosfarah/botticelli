// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { DELETE_ONE_ARTIFICIAL_ASSISTANT_CHANNEL } from '@shared/channels';

import { ArtificialAssistant } from '../../../../entity/ArtificialAssistant';
import { DeleteOneChannel } from '../../../common/DeleteOneChannel';

export class DeleteOneArtificialAssistantChannel extends DeleteOneChannel {
  constructor() {
    super({
      name: DELETE_ONE_ARTIFICIAL_ASSISTANT_CHANNEL,
      entity: ArtificialAssistant,
    });
  }
}
