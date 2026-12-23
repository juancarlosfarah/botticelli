// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import path from 'path';

import { packedApp } from '../app/app';
import { type Participant, holdInteraction } from '../app/interview';
import {
  addParticipants,
  createParticipant,
  importExperiment,
  saveApiKey,
  signIn,
} from '../app/screens';
import { expect, test } from '../app/test';
import { expectRecorded } from '../checks/recorded';
import { shortInterview, writeExperiment } from '../experiments/plan';
import { covers, interview } from '../matrix/matrix';
import { EDGE_PERSONAS, type Persona } from '../personas/personas';

/**
 * The app as its installers hold it: built for a release, with only the
 * packages and files that go into an installer. All other tests use a build
 * that counts which code runs, and the packages for development.
 */
test.use({ appOptions: { packed: true } });

const RESTLESS = EDGE_PERSONAS.find(({ id }) => id === 'restless') as Persona;

test(
  'the packed app: a complete interview, with everything around it',
  {
    annotation: [
      ...interview('short', RESTLESS),
      ...covers(
        'packed/interview/normal',
        'packed/interview/restart',
        'files/export/key-times',
      ),
    ],
  },
  async ({ app }) => {
    test.setTimeout(5 * 60_000);
    const participant: Participant = {
      name: RESTLESS.name,
      prompt: 'They were alone.',
    };
    const file = app.file('experiment.botticelli.json');
    const protocol = writeExperiment(file, shortInterview());
    await signIn(app);
    await saveApiKey(app, 'openai');
    await createParticipant(app, participant.name, participant.prompt);
    await importExperiment(app, file);
    await addParticipants(app, [participant.name]);

    // quits the app halfway, and ends it without warning as well
    const [interaction] = protocol.interactions;
    const held = await holdInteraction(app, RESTLESS, participant, interaction);
    await expectRecorded(app, protocol, participant, [held]);
  },
);

test(
  'the packed app has what belongs into an installer, and nothing else',
  { annotation: covers('packed/files/normal', 'packed/files/left-out') },
  async ({ app }) => {
    const { resources } = packedApp();
    const inside = path.join(resources, 'app');
    const repository = path.resolve(__dirname, '../..');
    const read = (folder: string, file: string): string =>
      fs.readFileSync(path.join(folder, file), 'utf8');

    expect(
      await app.electron.evaluate((electron) => electron.app.isPackaged),
    ).toBe(true);
    expect(read(inside, 'LICENSE')).toBe(read(repository, 'LICENSE'));
    const { version, license } = JSON.parse(read(repository, 'package.json'));
    expect(JSON.parse(read(inside, 'package.json'))).toMatchObject({
      version,
      license,
    });

    const files = fs
      .readdirSync(inside, { recursive: true })
      .map((file) => String(file).replaceAll('\\', '/'));
    expect(
      [...new Set(files.map((file) => file.split('/')[0]))].sort(),
    ).toEqual([
      'LICENSE',
      'e2e',
      'node_modules',
      'out',
      'package.json',
      'resources',
    ]);
    // the source, the tools for development, and a program that installers
    // bring themselves
    for (const leftover of [
      /\.map$/,
      /^node_modules\/(electron|electron-builder|vite|vitest|typescript)\//,
      /^node_modules\/ffmpeg-static\/ffmpeg(\.exe)?$/,
    ]) {
      expect(files.filter((file) => leftover.test(file))).toEqual([]);
    }
  },
);
