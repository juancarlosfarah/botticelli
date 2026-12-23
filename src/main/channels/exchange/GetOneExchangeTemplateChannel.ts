// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { GET_ONE_EXCHANGE_TEMPLATE_CHANNEL } from '@shared/channels';

import { ExchangeTemplate } from '../../entity/ExchangeTemplate';
import { GetOneChannel } from '../common/GetOneChannel';

export class GetOneExchangeTemplateChannel extends GetOneChannel<ExchangeTemplate> {
  constructor() {
    super({
      name: GET_ONE_EXCHANGE_TEMPLATE_CHANNEL,
      entity: ExchangeTemplate,
      relations: { triggers: true },
    });
  }
}
