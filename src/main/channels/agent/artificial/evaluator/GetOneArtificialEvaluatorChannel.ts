// SPDX-FileCopyrightText: 2024 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ArtificialEvaluator } from '@main/entity/ArtificialEvaluator';
import { GET_ONE_ARTIFICIAL_EVALUATOR_CHANNEL } from '@shared/channels';

import { GetOneChannel } from '../../../common/GetOneChannel';

export class GetOneArtificialEvaluatorChannel extends GetOneChannel {
  constructor() {
    super({
      name: GET_ONE_ARTIFICIAL_EVALUATOR_CHANNEL,
      entity: ArtificialEvaluator,
    });
  }
}
