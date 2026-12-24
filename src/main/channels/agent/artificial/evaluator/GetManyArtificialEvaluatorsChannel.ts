// SPDX-FileCopyrightText: 2024 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ArtificialEvaluator } from '@main/entity/ArtificialEvaluator';
import { GET_MANY_ARTIFICIAL_EVALUATORS_CHANNEL } from '@shared/channels';

import { GetManyChannel } from '../../../common/GetManyChannel';

export class GetManyArtificialEvaluatorsChannel extends GetManyChannel<ArtificialEvaluator> {
  constructor() {
    super({
      name: GET_MANY_ARTIFICIAL_EVALUATORS_CHANNEL,
      entity: ArtificialEvaluator,
      list: 'agents',
    });
  }
}
