// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { GET_ONE_INTERACTION_CHANNEL } from '@shared/channels';

import { Interaction } from '../../entity/Interaction';
import { GetOneChannel } from '../common/GetOneChannel';

export class GetOneInteractionChannel extends GetOneChannel<Interaction> {
  constructor() {
    super({
      name: GET_ONE_INTERACTION_CHANNEL,
      entity: Interaction,
      relations: { participant: true, exchanges: true, experiment: true },
      inParts: true,
    });
  }
}
