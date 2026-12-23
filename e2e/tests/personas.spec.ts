// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  type HeldInteraction,
  type Participant,
  holdInteraction,
} from '../app/interview';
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
import { CASE_STUDY, readProtocol } from '../checks/protocol';
import {
  type StoredKey,
  type StoredSession,
  sessionsInDatabase,
  sessionsInFile,
} from '../checks/sessions';
import { covers, interview, knownBug } from '../matrix/matrix';
import { STUDY_PERSONAS } from '../personas/personas';

const protocol = readProtocol(CASE_STUDY);

/** What every complete interview shows, whoever takes part in it. */
const CHECKED = covers(
  'safety/network/normal',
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
    },
  );
}
