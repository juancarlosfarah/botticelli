// SPDX-FileCopyrightText: 2025 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { GET_ONE_HUMAN_ASSISTANT_CHANNEL } from '@shared/channels';

import { HumanAssistant } from '../../../../entity/HumanAssistant';
import { GetOneChannel } from '../../../common/GetOneChannel';

export class GetOneHumanAssistantChannel extends GetOneChannel {
  constructor() {
    super({
      name: GET_ONE_HUMAN_ASSISTANT_CHANNEL,
      entity: HumanAssistant,
    });
  }
}
