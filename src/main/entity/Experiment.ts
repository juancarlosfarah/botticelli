// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  Column,
  Entity,
  JoinTable,
  ManyToMany,
  OneToMany,
  PrimaryGeneratedColumn,
  Relation,
} from 'typeorm';

import { Agent } from './Agent';
import { ExperimentInteractionTemplate } from './ExperimentInteractionTemplate';
import { Interaction } from './Interaction';

@Entity()
export class Experiment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text', default: '' })
  email: string = '';

  @Column({ default: '' })
  name: string = '';

  @Column({ default: '' })
  description: string = '';

  /**
   * Experiment prompt (QuIET prompt layer): describes the experimental setting
   * to the Interviewer. Optional; prepended after the Interviewer prompt.
   */
  @Column({ default: '' })
  modelInstructions: string = '';

  @OneToMany(() => Interaction, (interaction) => interaction.experiment, {
    eager: true,
  })
  interactions: Interaction[];

  @OneToMany(
    () => ExperimentInteractionTemplate,
    (experimentInteractionTemplate) => experimentInteractionTemplate.experiment,
    { eager: true },
  )
  interactionTemplates: Relation<ExperimentInteractionTemplate[]>;

  @ManyToMany(() => Agent)
  @JoinTable()
  participants: Agent[];
}
