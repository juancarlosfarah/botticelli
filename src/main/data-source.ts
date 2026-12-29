// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { app } from 'electron';
import log from 'electron-log/main';
import path from 'path';
import 'reflect-metadata';
import { DataSource } from 'typeorm';

import { Agent } from './entity/Agent';
import { ArtificialAgent } from './entity/ArtificialAgent';
import { ArtificialAssistant } from './entity/ArtificialAssistant';
import { ArtificialEvaluator } from './entity/ArtificialEvaluator';
import { ArtificialParticipant } from './entity/ArtificialParticipant';
import { Audio } from './entity/Audio';
import { Event } from './entity/Event';
import { Exchange } from './entity/Exchange';
import { ExchangeTemplate } from './entity/ExchangeTemplate';
import { Experiment } from './entity/Experiment';
import { ExperimentInteractionTemplate } from './entity/ExperimentInteractionTemplate';
import { HumanAgent } from './entity/HumanAgent';
import { HumanAssistant } from './entity/HumanAssistant';
import { HumanParticipant } from './entity/HumanParticipant';
import { Interaction } from './entity/Interaction';
import { InteractionTemplate } from './entity/InteractionTemplate';
import { InteractionTemplateExchangeTemplate } from './entity/InteractionTemplateExchangeTemplate';
import { KeyPressEvent } from './entity/KeyPressEvent';
import { Message } from './entity/Message';
import { Setting } from './entity/Setting';
import { Simulation } from './entity/Simulation';
import { SimulationInteractionTemplate } from './entity/SimulationInteractionTemplate';
import { Trigger } from './entity/Trigger';
import { writeInTurn } from './utils/writeInTurn';

export const databasePath = app.isPackaged
  ? path.join(app.getPath('userData'), 'database.sqlite')
  : path.resolve('database.sqlite');

export const AppDataSource = new DataSource({
  type: 'sqlite',
  database: databasePath,
  // `openDatabase` does it
  synchronize: false,
  logging: false,
  entities: [
    Agent,
    Exchange,
    ExchangeTemplate,
    Message,
    ArtificialAgent,
    ArtificialAssistant,
    ArtificialParticipant,
    ArtificialEvaluator,
    HumanAgent,
    HumanParticipant,
    HumanAssistant,
    Trigger,
    Interaction,
    InteractionTemplate,
    Experiment,
    InteractionTemplateExchangeTemplate,
    ExperimentInteractionTemplate,
    Simulation,
    Setting,
    SimulationInteractionTemplate,
    Event,
    KeyPressEvent,
    Audio,
  ],
});
writeInTurn(AppDataSource.manager);

/**
 * Opens the database, lets SQLite overwrite what is deleted from it, and then
 * brings its tables up to date, as that can replace a whole table. Otherwise,
 * what participants have written can be read in the file until something else
 * needs the space.
 */
export async function openDatabase(): Promise<void> {
  await AppDataSource.initialize();
  await AppDataSource.query('PRAGMA secure_delete = ON');
  await AppDataSource.synchronize();
  // once for what earlier versions of the app have deleted
  const [{ user_version: version }] = await AppDataSource.query(
    'PRAGMA user_version',
  );
  if (version > 0) return;
  try {
    await AppDataSource.query('VACUUM');
    await AppDataSource.query('PRAGMA user_version = 1');
  } catch (error) {
    // it needs as much space on the disk as the database has
    log.warn('the database could not be compacted:', error);
  }
}

/** Closes the database once all that is on its way there is stored. */
export async function closeDatabase(): Promise<void> {
  // this waits for its turn, too
  await AppDataSource.transaction(async () => undefined);
  await AppDataSource.destroy();
}
