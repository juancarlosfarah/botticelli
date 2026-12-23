// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { App } from '../app/app';
import {
  chat,
  doneButton,
  enter,
  messageBox,
  rate,
  reply,
  resume,
  say,
  storedExchanges,
} from '../app/chat';
import { type HeldInteraction, holdInteraction } from '../app/interview';
import { make } from '../app/make';
import { ask, prepare, saveKeys } from '../app/prepare';
import { goTo, participantRow, signIn } from '../app/screens';
import { expect, test } from '../app/test';
import { expectPrompts, expectSession } from '../checks/interview';
import type { StoredExchange } from '../checks/sessions';
import { sessionsInDatabase } from '../checks/sessions';
import { MET, NOT_MET } from '../checks/triggers';
import { type ModelPlan, oneInteraction } from '../experiments/plan';
import { covers, knownBug } from '../matrix/matrix';
import { type Answer, fixedQuestion } from '../model/simulatedModel';
import { STUDY_PERSONAS } from '../personas/personas';

/** Milliseconds from the start of an Exchange to its completion. */
const took = ({ startedAt, completedAt }: StoredExchange): number =>
  (completedAt as number) - (startedAt as number);

/** Evaluators answer with these, one after the other, and then with "No". */
function judgeWith(app: App, ...verdicts: Answer[]): void {
  app.model.answer = ({ model }, n): Answer =>
    model.startsWith('simulated-judge')
      ? verdicts.shift() ?? NOT_MET
      : fixedQuestion(n);
}

// ---------------------------------------------------------------------- time

test(
  'time completes each Exchange by itself, counted from its own start',
  {
    annotation: covers(
      'paper/m4/normal',
      'triggers/time/normal',
      'triggers/time/own-start',
      'triggers/conditions/first',
    ),
  },
  async ({ app }) => {
    const { page } = app;
    const prepared = await prepare(
      app,
      oneInteraction(
        { seconds: 2, cue: 'The first cue.' },
        { seconds: 3, cue: 'The second cue.', replies: 3 },
      ),
    );
    await enter(app, prepared);

    // the participant does nothing, …
    await expect(doneButton(app)).toBeVisible();
    // … and may still answer when the time is over
    await reply(app, 'I was looking at the lake.');
    await doneButton(app).click();

    // the second one needs three replies or three seconds
    await expect(page.getByText('The second cue.')).toBeVisible();
    await reply(app, 'I went on.');
    await expect(doneButton(app)).toBeVisible();

    const [first, second] = await storedExchanges(app);
    for (const [exchange, seconds] of [
      [first, 2],
      [second, 3],
    ] as const) {
      expect(exchange).toMatchObject({ completed: true, completedBy: 'time' });
      expect(took(exchange)).toBeGreaterThanOrEqual(seconds * 1000);
      // the page checks a quarter of a second later; the rest is for a busy computer
      expect(took(exchange)).toBeLessThan(seconds * 1000 + 5_000);
    }
    expect(first.messages).toHaveLength(3);
    expect(second.startedAt).toBeGreaterThanOrEqual(
      first.dismissedAt as number,
    );
  },
);

test(
  'a reply after the time is over completes the Exchange, and is answered',
  { annotation: covers('triggers/time/with-a-reply') },
  async ({ app }) => {
    const { page } = app;
    const prepared = await prepare(app, oneInteraction({ seconds: 2 }));
    // as in a window that the system has put to rest: its own timer stays silent
    await page.evaluate(() => {
      const setTimer = window.setTimeout.bind(window);
      window.setTimeout = ((run: () => void, wait = 0) =>
        wait > 1_500 ? 0 : setTimer(run, wait)) as typeof setTimeout;
    });
    await enter(app, prepared);
    await reply(app, 'It was quiet.');
    const [early] = await storedExchanges(app);
    await page.waitForTimeout(
      Math.max(0, (early.startedAt as number) + 2_000 - Date.now()) + 100,
    );
    await expect(doneButton(app)).toBeHidden();
    expect((await storedExchanges(app))[0].completed).toBe(false);

    await reply(app, 'It still is.');
    await expect(doneButton(app)).toBeVisible();
    const [exchange] = await storedExchanges(app);
    expect(exchange).toMatchObject({ completed: true, completedBy: 'time' });
    const late = exchange.messages[3];
    expect(late.content).toBe('It still is.');
    expect(exchange.completedAt).toBeGreaterThanOrEqual(late.createdAt);
  },
);

test(
  'the time goes on while the app is closed',
  { annotation: covers('triggers/time/closed') },
  async ({ app }) => {
    const prepared = await prepare(app, oneInteraction({ seconds: 3 }));
    await enter(app, prepared);
    await reply(app, 'It was quiet.');
    await app.close();
    await new Promise((resolve) => setTimeout(resolve, 3_000));

    await app.open();
    const [away] = await storedExchanges(app);
    expect(away).toMatchObject({ started: true, completed: false });
    await signIn(app);
    await goTo(app, `/experiments/${prepared.id}`);
    await resume(app, prepared);
    await expect(doneButton(app)).toBeVisible();
    const [exchange] = await storedExchanges(app);
    expect(exchange).toMatchObject({
      completed: true,
      completedBy: 'time',
      startedAt: away.startedAt,
    });
    expect(took(exchange)).toBeGreaterThanOrEqual(3_000);
  },
);

// ------------------------------------------------------------------ criteria

test(
  'evaluators judge the conversation until a criterion is met',
  {
    annotation: covers(
      'paper/m4/normal',
      'paper/m5/normal',
      'triggers/criterion/normal',
      'triggers/criterion/no',
      'triggers/criterion/several',
      'triggers/criterion/own-model',
      'triggers/criterion/afterwards',
      'triggers/conditions/first',
      'triggers/conditions/none-asked',
    ),
  },
  async ({ app }) => {
    test.setTimeout(3 * 60_000);
    const [brief] = STUDY_PERSONAS;
    const own: ModelPlan = {
      provider: 'anthropic',
      model: 'simulated-judge-of-its-own',
      parameters: { temperature: 0, maxTokens: 5 },
    };
    const { protocol, participants } = await prepare(app, {
      prompt: 'They have walked around a lake.',
      interactions: [
        {
          prompt: 'Keep to the walk.',
          exchanges: [
            { criteria: [{ criterion: 'They name an animal.' }] },
            {
              criteria: [
                {
                  criterion: 'They name a color.',
                  prompt: 'You judge colors.',
                },
              ],
            },
            {
              criteria: [
                { criterion: 'They name a bird.' },
                { criterion: 'They name a boat.', model: own },
              ],
            },
            { replies: 2, criteria: [{ criterion: 'They want to stop.' }] },
          ],
        },
      ],
    });
    judgeWith(
      app,
      // met by the second reply, before the Question that follows it
      ...[NOT_MET, NOT_MET, MET],
      // met by the first reply together with the Question that follows it
      ...[NOT_MET, MET],
      // two criteria: the second one is met first, by the second reply
      ...[NOT_MET, NOT_MET, NOT_MET, NOT_MET, NOT_MET, MET],
      // never met: the number of replies decides, without asking again
      ...[NOT_MET, NOT_MET],
    );
    const held: HeldInteraction[] = [
      // one reply more in the first three, which nobody judges
      await holdInteraction(
        app,
        brief,
        participants[0],
        protocol.interactions[0],
        3,
      ),
    ];
    expect(held[0].exchanges.map(({ sent }) => sent.length)).toEqual([
      3, 2, 3, 2,
    ]);
    expectPrompts(protocol, participants[0], held);
    const [session] = await sessionsInDatabase(app.database);
    expectSession(protocol, participants[0], held, session);
    expect(
      session.interactions[0].exchanges.map(({ completedBy }) => completedBy),
    ).toEqual(['criterion', 'criterion', 'criterion', 'replies']);
  },
);

test(
  'only an answer that begins with "Yes" counts as one',
  { annotation: covers('triggers/criterion/wording') },
  async ({ sharedApp: app }) => {
    await saveKeys(app);
    const evaluator = await make.evaluator(app, 'Evaluator', {
      model: 'simulated-judge',
    });
    const assistant = await make.assistant(app, 'Interviewer');
    const trigger = await make.trigger(app, 'Done', { evaluator });
    const exchangeTemplate = await make.exchangeTemplate(app, 'Topic', {
      assistant,
      triggers: [trigger],
      softLimit: 0,
    });
    const interactionTemplate = await make.interactionTemplate(app, 'Talk', {
      exchangeTemplates: [exchangeTemplate],
    });
    const counts = async (answer: Answer): Promise<boolean> => {
      const participant = await make.participant(app, 'Robin Example');
      const experiment = await make.experiment(app, 'Study', {
        interactionTemplates: [interactionTemplate],
        participants: [participant],
      });
      const [{ id }] = await app.database.all<{ id: string }>(
        `SELECT exchange.id FROM exchange
           JOIN interaction ON interaction.id = exchange.interactionId
          WHERE interaction.experimentId = ?`,
        experiment,
      );
      await ask(app, 'message:post', {
        exchangeId: id,
        content: 'That is all.',
        sender: { id: participant },
        inputType: 'text',
      });
      judgeWith(app, answer);
      await ask(app, 'response:generate', { exchangeId: id });
      const [{ completed }] = await app.database.all<{ completed: number }>(
        'SELECT completed FROM exchange WHERE id = ?',
        id,
      );
      return Boolean(completed);
    };

    const yes = [
      'Yes',
      'yes',
      'YES.',
      ' Yes',
      '"Yes"',
      '**Yes**',
      'Yes, the participant said so.',
      'Yes\n\nThey have finished.',
    ];
    const no = [
      'No',
      'No.',
      'no, not yes',
      'Not yet',
      'Yesterday they did',
      'Eyes',
      'The answer is yes',
      'Maybe',
      '1',
    ];
    const said: Record<string, boolean> = {};
    for (const answer of [...yes, ...no]) said[answer] = await counts(answer);
    said['(empty)'] = await counts({ fault: 'empty' });
    expect(said).toEqual({
      ...Object.fromEntries(yes.map((answer) => [answer, true])),
      ...Object.fromEntries([...no, '(empty)'].map((item) => [item, false])),
    });
  },
);

for (const [when, verdicts] of [
  ['before', [{ status: 400 }]],
  ['with', [NOT_MET, { status: 400 }]],
] as const) {
  test(
    `an evaluator that fails ${when} the next Question does not stop the interview`,
    { annotation: covers(`triggers/criterion/fails-${when}`) },
    async ({ app }) => {
      const prepared = await prepare(
        app,
        oneInteraction({ criteria: [{ criterion: 'They want to stop.' }] }),
      );
      judgeWith(app, ...verdicts);
      await enter(app, prepared);
      await say(app, 'It was quiet.');
      await expect
        .poll(async () => (await storedExchanges(app))[0].messages.length)
        .toBeGreaterThan(1);
      await expect.poll(async () => (await chat(app)).length).toBe(3);
      await knownBug('evaluator-failure', async () =>
        expect(await chat(app)).toEqual([
          { from: 'bot', text: 'What did you see on part 1 of the way?' },
          { from: 'You', text: 'It was quiet.' },
          { from: 'bot', text: expect.stringContaining('(question') },
        ]),
      );
    },
  );
}

test(
  'a criterion without an evaluator does not stop the interview',
  { annotation: covers('triggers/criterion/no-evaluator') },
  async ({ app }) => {
    const prepared = await prepare(
      app,
      oneInteraction({ criteria: [{ criterion: 'They want to stop.' }] }),
    );
    // as in a database from before evaluators were required
    await app.database.change('UPDATE "trigger" SET evaluatorId = NULL');
    await enter(app, prepared);
    await reply(app, 'It was quiet.');
    await reply(app, 'It still is.');
    await expect(doneButton(app)).toBeHidden();
    expect(app.model.chats.map(({ model }) => model)).toEqual([
      'simulated-large',
      'simulated-large',
    ]);
    expect(app.log).toContain('has no evaluator');
  },
);

// ------------------------------------------------------------------- replies

test(
  'the reply limit ends an Exchange',
  {
    annotation: covers(
      'triggers/reply-limit/normal',
      'triggers/reply-limit/message',
    ),
  },
  async ({ app }) => {
    const { page } = app;
    const prepared = await prepare(
      app,
      oneInteraction(
        {
          replies: 1,
          replyLimit: 3,
          messageOnComplete: 'You may go on.',
          messageOnReplyLimit: 'That was the last one.',
        },
        { cue: 'The second cue.' },
      ),
    );
    await enter(app, prepared);
    for (const text of ['One.', 'Two.']) {
      await reply(app, text);
      await expect(page.getByText('You may go on.')).toBeVisible();
      await expect(messageBox(app)).toBeVisible();
    }
    // the box is gone before the reply's answer has come
    await messageBox(app).fill('Three.');
    await page.keyboard.press('Enter');
    await expect(page.getByText(fixedQuestion(3))).toBeVisible();
    await expect(messageBox(app)).toBeHidden();
    await expect(page.getByText('You may go on.')).toBeHidden();
    await knownBug('reply-limit-message', () =>
      expect(page.getByText('That was the last one.')).toBeVisible({
        timeout: 2_000,
      }),
    );
    await doneButton(app).click();
    await expect(page.getByText('The second cue.')).toBeVisible();
    const [exchange] = await storedExchanges(app);
    expect(exchange.messages).toHaveLength(7);
    expect(exchange).toMatchObject({ completedBy: 'replies', dismissed: true });
  },
);

for (const [kind, replies] of [
  ['alone', 0],
  ['below', 3],
] as const) {
  test(
    `a reply limit ${
      kind === 'alone' ? 'without a Trigger' : 'below the Trigger'
    } ends an Exchange too`,
    { annotation: covers(`triggers/reply-limit/${kind}`) },
    async ({ app }) => {
      const prepared = await prepare(
        app,
        oneInteraction({ replies, replyLimit: 2 }),
      );
      await enter(app, prepared);
      await reply(app, 'One.');
      await expect(messageBox(app)).toBeVisible();
      await messageBox(app).fill('Two.');
      await app.page.keyboard.press('Enter');
      await expect(app.page.getByText(fixedQuestion(2))).toBeVisible();
      await knownBug('reply-limit-needs-a-trigger', async () => {
        await expect(messageBox(app)).toBeHidden({ timeout: 2_000 });
        await expect(doneButton(app)).toBeVisible({ timeout: 2_000 });
      });
    },
  );
}

test(
  'without a Trigger, an Exchange goes on until the researcher ends it',
  { annotation: covers('triggers/manual/normal') },
  async ({ app }) => {
    const { page } = app;
    const prepared = await prepare(
      app,
      oneInteraction(
        { name: 'One' },
        { name: 'Two', cue: 'The second cue.', replies: 1 },
      ),
    );
    await enter(app, prepared);
    for (const text of ['One.', 'Two.', 'Three.']) await reply(app, text);
    await expect(page.getByRole('button', { name: 'Done' })).toBeHidden();
    expect((await storedExchanges(app))[0]).toMatchObject({
      started: true,
      completed: false,
      completedBy: null,
    });

    await page.getByRole('link', { name: 'Back' }).click();
    await participantRow(app, prepared.participants[0].name)
      .getByRole('button', { name: 'Two' })
      .click();
    await resume(app, prepared);
    await expect(page.getByText('The second cue.')).toBeVisible();
  },
);

test(
  'a cue is no reply, also without an Interviewer',
  { annotation: covers('triggers/replies/cue') },
  async ({ app }) => {
    // two ratings, asked by nobody
    const prepared = await prepare(
      app,
      oneInteraction({ inputType: 'scale', replies: 2, interviewer: null }),
    );
    await enter(app, prepared);
    await rate(app, 3);
    await expect
      .poll(async () => (await storedExchanges(app))[0].messages.length)
      .toBe(2);
    await knownBug('cue-counts-as-a-reply', () =>
      expect(doneButton(app)).toBeHidden({ timeout: 2_000 }),
    );
  },
);
