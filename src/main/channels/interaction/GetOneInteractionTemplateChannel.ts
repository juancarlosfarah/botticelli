// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { GET_ONE_INTERACTION_TEMPLATE_CHANNEL } from '@shared/channels';

import { InteractionTemplate } from '../../entity/InteractionTemplate';
import { GetOneChannel } from '../common/GetOneChannel';

export class GetOneInteractionTemplateChannel extends GetOneChannel<InteractionTemplate> {
  constructor() {
    super({
      name: GET_ONE_INTERACTION_TEMPLATE_CHANNEL,
      entity: InteractionTemplate,
      relations: {
        exchangeTemplates: {
          exchangeTemplate: true,
          interactionTemplate: true,
        },
      },
    });
  }
}
