// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { App } from '../app/app';
import {
  type HeldInteraction,
  type Participant,
  holdInteraction,
} from '../app/interview';
import { prepare } from '../app/prepare';
import {
  API_KEY,
  addParticipants,
  createParticipant,
  exportExperiment,
  loadCaseStudy,
  saveApiKey,
  signIn,
} from '../app/screens';
import { expect, test } from '../app/test';
import {
  expectPrivateLog,
  expectPrompts,
  expectSession,
} from '../checks/interview';
import { CASE_STUDY, type Protocol, readProtocol } from '../checks/protocol';
import {
  type StoredKey,
  type StoredSession,
  sessionsInDatabase,
  sessionsInFile,
} from '../checks/sessions';
import { shortInterview } from '../experiments/plan';
import { covers, interview, knownBug } from '../matrix/matrix';
import { EDGE_PERSONAS, STUDY_PERSONAS } from '../personas/personas';

/** What every complete interview shows, whoever takes part in it. */
const CHECKED = covers(
  'safety/network/normal',
  'paper/m1/normal',
  'paper/m2/normal',
  'paper/m3/normal',
  'paper/m4/normal',
  'paper/m5/normal',
  'paper/m7/normal',
  'paper/m9/normal',
  'paper/m12/normal',
  'paper/i6/normal',
  'paper/i7/normal',
  'paper/c5/normal',
  'paper/c7/normal',
  'paper/c8/normal',
  'paper/c9/normal',
  'paper/c11/normal',
  'paper/c13/normal',
  'paper/c14/normal',
  'paper/c15/normal',
  'interview/interaction/normal',
  'interview/interaction/several',
  'interview/text/normal',
  'interview/rating/normal',
  'triggers/replies/normal',
  'prompts/layers/normal',
  'prompts/layers/blank',
  'prompts/history/normal',
  'prompts/history/other-exchanges',
  'prompts/parameters/none',
  'storage/messages/normal',
  'storage/key-presses/normal',
  'storage/key-presses/corrections',
  'storage/generation/normal',
  'storage/progress/normal',
  'files/example/normal',
  'files/export/conversations',
  'files/export/key-times',
  'privacy/log/normal',
);
const ALSO_CHECKED: Record<string, ReturnType<typeof covers>> = {
  talkative: covers(
    'triggers/replies/more-replies',
    'interview/text/send-button',
    'paper/c6/normal',
  ),
};

const keysIn = ({ interactions }: StoredSession): StoredKey[] =>
  interactions.flatMap(({ exchanges }) =>
    exchanges.flatMap(({ messages }) => messages.flatMap(({ keys }) => keys)),
  );

/** What was held, with the key press times as they are in a file for now. */
const inWholeMilliseconds = (held: HeldInteraction[]): HeldInteraction[] =>
  held.map(({ interaction, exchanges }) => ({
    interaction,
    exchanges: exchanges.map(({ exchange, sent }) => ({
      exchange,
      sent: sent.map((item) => ({
        ...item,
        keys: item.keys.map((key) => ({
          ...key,
          timestamp: Math.trunc(key.timestamp),
        })),
      })),
    })),
  }));

/** Compares what a persona did with everything that is left of it. */
async function expectRecorded(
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
    await knownBug('export-key-times', () =>
      expect(keysIn(sessions[0])).toEqual(keysIn(stored)),
    );
    expectSession(
      protocol,
      participant,
      inWholeMilliseconds(held),
      sessions[0],
    );
  });

  expectPrivateLog(app, [participant], held, API_KEY);
}

for (const persona of STUDY_PERSONAS) {
  const annotation = [
    ...interview('case-study', persona),
    ...CHECKED,
    ...(ALSO_CHECKED[persona.id] ?? []),
  ];
  test(
    `${persona.name} completes the case study`,
    { annotation },
    async ({ app }) => {
      test.setTimeout(10 * 60_000);
      const participant: Participant = { name: persona.name };
      await test.step('set up the Experiment', async () => {
        await signIn(app);
        await saveApiKey(app, 'openai');
        await createParticipant(app, participant.name);
        await loadCaseStudy(app);
        await addParticipants(app, [participant.name]);
      });

      const protocol = readProtocol(CASE_STUDY);
      const held: HeldInteraction[] = [];
      for (const [index, interaction] of protocol.interactions.entries()) {
        await test.step(interaction.name, async () => {
          held.push(
            await holdInteraction(
              app,
              persona,
              participant,
              interaction,
              persona.extraReplies[index],
            ),
          );
        });
      }
      await expectRecorded(app, protocol, participant, held);
    },
  );
}

/** What each of the others brings to a complete interview. */
const EDGES: Record<string, ReturnType<typeof covers>> = {
  silent: covers('interview/text/blank'),
  endless: covers('interview/text/long', 'storage/key-presses/many'),
  pasting: covers(
    'interview/text/line-breaks',
    'interview/text/pasted',
    'storage/key-presses/pasted',
  ),
  multilingual: covers(
    'interview/text/scripts',
    'storage/key-presses/other-keyboards',
    'storage/key-presses/input-method',
  ),
  hasty: covers('interview/text/twice', 'interview/rating/changed'),
  contrary: covers('interview/text/instructions'),
  restless: covers(
    'interview/leaving/back',
    'interview/leaving/reload',
    'interview/leaving/quit',
    'interview/leaving/crash',
  ),
};

for (const persona of EDGE_PERSONAS) {
  const annotation = [
    ...interview('short', persona),
    ...covers(
      `personas/edge/${persona.id}`,
      'paper/i9/normal',
      'paper/m13/normal',
      'files/export/conversations',
      'files/export/key-times',
    ),
    ...EDGES[persona.id],
  ];
  test(
    `${persona.name} completes a short interview`,
    { annotation },
    async ({ app }) => {
      test.setTimeout(5 * 60_000);
      const { protocol, participants } = await prepare(app, shortInterview(), [
        { name: persona.name, prompt: 'They were alone.' },
      ]);
      const [participant] = participants;
      const [interaction] = protocol.interactions;
      const held = await holdInteraction(
        app,
        persona,
        participant,
        interaction,
      );
      await expectRecorded(app, protocol, participant, [held]);
    },
  );
}
