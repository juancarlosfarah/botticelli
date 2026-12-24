// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { GET_MANY_INTERACTIONS_CHANNEL } from '@shared/channels';

import { Interaction } from '../../entity/Interaction';
import { GetManyChannel } from '../common/GetManyChannel';

export class GetManyInteractionsChannel extends GetManyChannel<Interaction> {
  constructor() {
    super({
      name: GET_MANY_INTERACTIONS_CHANNEL,
      entity: Interaction,
      list: 'interactions',
      relations: { participant: true },
      loadEagerRelations: false,
    });
  }
}
