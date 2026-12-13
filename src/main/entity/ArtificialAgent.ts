// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ChildEntity, Column, TableInheritance } from 'typeorm';

import type { ModelParameters } from '../../shared/llm/providers';
import { Agent } from './Agent';

@ChildEntity()
@TableInheritance({ column: { type: 'varchar', name: 'role' } })
export abstract class ArtificialAgent extends Agent {
  /**
   * The language model provider (see ProviderKind). Agents created before
   * providers were configurable have none and use OpenAI.
   */
  @Column({ type: 'text', nullable: true })
  provider: string | null = null;

  /** The model ID, as the provider names it. */
  @Column({ type: 'text', nullable: true })
  model: string | null = null;

  /** Optional sampling parameters (temperature, top-p, max tokens). */
  @Column({ type: 'simple-json', nullable: true })
  parameters: ModelParameters | null = null;

  /** Base URL of an OpenAI-compatible server. */
  @Column({ type: 'text', nullable: true })
  baseUrl: string | null = null;
}
