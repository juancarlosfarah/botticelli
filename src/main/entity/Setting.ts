// SPDX-FileCopyrightText: 2025 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import Language from '@shared/enums/Language';
import type { ModelSettings } from '@shared/llm/providers';
import { Unique } from 'typeorm';
import {
  AfterLoad,
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity()
@Unique(['email'])
export class Setting {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /**
   * The language model that new Interviewers and Evaluators start with.
   * API keys are not settings: they are kept, encrypted, in the credential
   * store (see src/main/credentials).
   */
  @Column({ type: 'simple-json', nullable: true })
  defaultModel: ModelSettings | null = null;

  @Column({ type: 'text', default: '' })
  email: string = '';

  @Column({ type: 'text', default: Language.EN })
  language: Language = Language.EN;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'datetime' })
  updatedAt: Date;

  @AfterLoad()
  getCreatedAt(): void {
    this.createdAt = this.createdAt.toISOString();
  }

  @AfterLoad()
  getUpdatedAt(): void {
    this.updatedAt = this.updatedAt.toISOString();
  }
}
