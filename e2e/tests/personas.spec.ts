// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  type HeldInteraction,
  type Participant,
  holdInteraction,
} from '../app/interview';
import { prepare } from '../app/prepare';
import {
  addParticipants,
  createParticipant,
  loadCaseStudy,
  saveApiKey,
  signIn,
} from '../app/screens';
import { test } from '../app/test';
import { CASE_STUDY, readProtocol } from '../checks/protocol';
import { expectRecorded } from '../checks/recorded';
import { shortInterview } from '../experiments/plan';
import { covers, interview } from '../matrix/matrix';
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
