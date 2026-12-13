// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ChildEntity } from 'typeorm';

import { ArtificialAgent } from './ArtificialAgent';

@ChildEntity()
export class ArtificialParticipant extends ArtificialAgent {}
