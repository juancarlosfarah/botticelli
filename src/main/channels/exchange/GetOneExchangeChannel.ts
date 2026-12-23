// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { GET_ONE_EXCHANGE_CHANNEL } from '@shared/channels';

import { Exchange } from '../../entity/Exchange';
import { GetOneChannel } from '../common/GetOneChannel';

export class GetOneExchangeChannel extends GetOneChannel<Exchange> {
  constructor() {
    super({
      name: GET_ONE_EXCHANGE_CHANNEL,
      entity: Exchange,
      relations: { triggers: true, interaction: true },
    });
  }
}
