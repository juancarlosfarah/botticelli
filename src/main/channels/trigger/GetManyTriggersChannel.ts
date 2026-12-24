// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { Trigger } from '@main/entity/Trigger';
import { GET_MANY_TRIGGERS_CHANNEL } from '@shared/channels';

import { GetManyChannel } from '../common/GetManyChannel';

export class GetManyTriggersChannel extends GetManyChannel<Trigger> {
  constructor() {
    super({
      name: GET_MANY_TRIGGERS_CHANNEL,
      entity: Trigger,
      list: 'triggers',
    });
  }
}
