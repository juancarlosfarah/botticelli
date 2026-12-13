// SPDX-FileCopyrightText: 2023 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity()
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  firstName: string;

  @Column()
  lastName: string;

  @Column()
  age: number;
}
