// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import InputType from '@shared/enums/InputType';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinTable,
  ManyToMany,
  ManyToOne,
  PrimaryGeneratedColumn,
  Relation,
  UpdateDateColumn,
} from 'typeorm';

import { Agent } from './Agent';
import { Trigger } from './Trigger';

@Entity()
export class ExchangeTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text', default: '' })
  email: string;

  @Column({ default: '' })
  name: string = '';

  @Column({ default: '' })
  description: string = '';

  @Column({ default: '' })
  instructions: string = '';

  @Column({ default: '' })
  participantInstructionsOnComplete: string = '';

  @Column({ default: '' })
  participantInstructionsOnHardComplete: string = '';

  @Column({ default: '' })
  cue: string = '';

  @Column({ type: 'text', default: InputType.Text })
  inputType: InputType = InputType.Text;

  @Column({ default: 0 })
  softLimit: number = 0;

  @Column({ default: 0 })
  hardLimit: number = 0;

  /**
   * Elapsed-time Trigger: seconds after the Exchange starts after which it is
   * marked as completed (0 = off). The reply-count Trigger is `softLimit`.
   */
  @Column({ default: 0 })
  timeLimit: number = 0;

  @ManyToOne(() => Agent, { eager: true })
  assistant: Relation<Agent>;

  @ManyToMany(() => Trigger)
  @JoinTable()
  triggers: Trigger[];

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'datetime' })
  updatedAt: Date;
}
