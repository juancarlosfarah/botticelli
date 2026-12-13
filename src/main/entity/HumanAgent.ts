// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ChildEntity, TableInheritance } from 'typeorm';

import { Agent } from './Agent';

@ChildEntity()
@TableInheritance({ column: { type: 'varchar', name: 'role' } })
export class HumanAgent extends Agent {}
