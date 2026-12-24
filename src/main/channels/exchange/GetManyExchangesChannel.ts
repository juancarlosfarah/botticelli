// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { GET_MANY_EXCHANGES_CHANNEL } from '@shared/channels';

import { Exchange } from '../../entity/Exchange';
import { GetManyChannel } from '../common/GetManyChannel';

export class GetManyExchangesChannel extends GetManyChannel<Exchange> {
  constructor() {
    super({
      name: GET_MANY_EXCHANGES_CHANNEL,
      entity: Exchange,
      list: 'exchanges',
      relations: {
        assistant: true,
        interaction: { participant: true },
        messages: true,
      },
      loadEagerRelations: false,
    });
  }
}
