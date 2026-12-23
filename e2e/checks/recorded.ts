// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { expect, test } from '@playwright/test';

import type { App } from '../app/app';
import type { HeldInteraction, Participant } from '../app/interview';
import { API_KEY, exportExperiment } from '../app/screens';
import { expectPrivateLog, expectPrompts, expectSession } from './interview';
import type { Protocol } from './protocol';
import {
  type StoredKey,
  type StoredSession,
  sessionsInDatabase,
  sessionsInFile,
} from './sessions';

const keysIn = ({ interactions }: StoredSession): StoredKey[] =>
  interactions.flatMap(({ exchanges }) =>
    exchanges.flatMap(({ messages }) => messages.flatMap(({ keys }) => keys)),
  );

/**
 * Compares what a persona did with everything that is left of it: what the
 * model received, the database, an export and the log.
 */
export async function expectRecorded(
  app: App,
  protocol: Protocol,
  participant: Participant,
  held: HeldInteraction[],
): Promise<void> {
  await test.step('compare what the model received', () =>
    expectPrompts(protocol, participant, held));

  const [stored, ...others] = await sessionsInDatabase(app.database);
  await test.step('compare what the app stored', () => {
    expect(others).toEqual([]);
    expectSession(protocol, participant, held, stored);
  });

  await test.step('compare what the app exported', async () => {
    const file = app.file('export.json');
    await exportExperiment(app, file);
    const sessions = sessionsInFile(file);
    expect(sessions).toHaveLength(1);
    expect(keysIn(sessions[0])).toEqual(keysIn(stored));
    expectSession(protocol, participant, held, sessions[0]);
  });

  expectPrivateLog(app, [participant], held, API_KEY);
}
