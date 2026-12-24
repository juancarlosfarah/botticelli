// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { GET_MANY_EXCHANGE_TEMPLATES_CHANNEL } from '@shared/channels';

import { ExchangeTemplate } from '../../entity/ExchangeTemplate';
import { GetManyChannel } from '../common/GetManyChannel';

export class GetManyExchangeTemplatesChannel extends GetManyChannel<ExchangeTemplate> {
  constructor() {
    super({
      name: GET_MANY_EXCHANGE_TEMPLATES_CHANNEL,
      entity: ExchangeTemplate,
      list: 'exchangeTemplates',
    });
  }
}
