// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { DELETE_ONE_TRIGGER_CHANNEL } from '@shared/channels';

import { Exchange } from '../../entity/Exchange';
import { ExchangeTemplate } from '../../entity/ExchangeTemplate';
import { Trigger } from '../../entity/Trigger';
import { DeleteOneChannel } from '../common/DeleteOneChannel';

export class DeleteOneTriggerChannel extends DeleteOneChannel {
  constructor() {
    super({
      name: DELETE_ONE_TRIGGER_CHANNEL,
      entity: Trigger,
      usedBy: [
        [Exchange, 'triggers'],
        [ExchangeTemplate, 'triggers'],
      ],
    });
  }
}
