// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { GET_MANY_INTERACTION_TEMPLATES_CHANNEL } from '@shared/channels';

import { InteractionTemplate } from '../../entity/InteractionTemplate';
import { GetManyChannel } from '../common/GetManyChannel';

export class GetManyInteractionTemplatesChannel extends GetManyChannel<InteractionTemplate> {
  constructor() {
    super({
      name: GET_MANY_INTERACTION_TEMPLATES_CHANNEL,
      entity: InteractionTemplate,
      list: 'interactionTemplates',
    });
  }
}
