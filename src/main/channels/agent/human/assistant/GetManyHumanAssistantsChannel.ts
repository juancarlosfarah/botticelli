// SPDX-FileCopyrightText: 2025 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { HumanAssistant } from '@main/entity/HumanAssistant';
import { GET_MANY_HUMAN_ASSISTANTS_CHANNEL } from '@shared/channels';

import { GetManyChannel } from '../../../common/GetManyChannel';

export class GetManyHumanAssistantsChannel extends GetManyChannel<HumanAssistant> {
  constructor() {
    super({
      name: GET_MANY_HUMAN_ASSISTANTS_CHANNEL,
      entity: HumanAssistant,
      list: 'agents',
    });
  }
}
