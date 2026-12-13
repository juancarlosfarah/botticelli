// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  AfterLoad,
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  Relation,
  TableInheritance,
  UpdateDateColumn,
} from 'typeorm';

import AgentType from '../../shared/interfaces/AgentType';
import { Message } from './Message';

@Entity()
@TableInheritance({ column: { type: 'varchar', name: 'type' } })
export class Agent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text', default: '' })
  email: string = '';

  @Column({ default: '' })
  name: string = '';

  @Column({ default: '' })
  description: string = '';

  /**
   * Participant prompt (QuIET prompt layer): what the Interviewer knows about
   * this agent when it takes part in an Interaction as the participant. Leave
   * empty for an anonymous participant. Unused for other roles.
   */
  @Column({ default: '' })
  modelInstructions: string = '';

  @Column({ type: 'varchar' })
  type: AgentType;

  @OneToMany(() => Message, (message) => message.sender)
  messages: Relation<Message>[];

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
