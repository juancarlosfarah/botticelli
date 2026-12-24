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
  storedInteractions,
} from '../app/chat';
import { compose } from '../app/keyboard';
import { prepare } from '../app/prepare';
import { goTo, signIn } from '../app/screens';
import { expect, test } from '../app/test';
import { oneInteraction } from '../experiments/plan';
import { covers, expectCase } from '../matrix/matrix';

/** Single moments of an interview in which something could go wrong. */

const texts = async (app: App): Promise<string[]> =>
  (await chat(app)).map(({ text }) => text);

// ------------------------------------------------------------------- the end

test(
  'a double click on "Done" ends one Exchange, not two',
  { annotation: covers('interview/done/double-click') },
  async ({ app }) => {
    const prepared = await prepare(
      app,
      oneInteraction({ replies: 1 }, { replies: 1 }, { replies: 1 }),
    );
    await enter(app, prepared);
    await reply(app, 'I saw a boat.');
    await doneButton(app).dblclick();
    const [first, second, third] = prepared.protocol.interactions[0].exchanges;
    await expect.poll(() => texts(app)).toEqual([second.cue]);
    await reply(app, 'And a bridge.');
    await doneButton(app).click();
    await expect.poll(() => texts(app)).toEqual([third.cue]);
    // an Exchange starts once it is on the screen, so that is stored later
    await expect
      .poll(() => storedExchanges(app))
      .toMatchObject([
        { completedBy: 'replies', dismissed: true, messages: { length: 3 } },
        { completedBy: 'replies', dismissed: true, messages: { length: 3 } },
        { started: true, completed: false, dismissed: false },
      ]);
    expect(first.cue).not.toBe(second.cue);
  },
);

test(
  'a Question that comes after "Done" stays in its own Exchange',
  { annotation: covers('interview/done/late-question') },
  async ({ app }) => {
    const prepared = await prepare(
      app,
      oneInteraction({ replies: 1 }, { replies: 2 }),
    );
    await enter(app, prepared);
    await reply(app, 'I saw a boat.');
    app.model.hold();
    app.model.next('How big was the boat?');
    await say(app, 'It was red.');
    await expect.poll(() => app.model.chats.length).toBe(2);
    await doneButton(app).click();
    const [, { cue }] = prepared.protocol.interactions[0].exchanges;
    await expect.poll(() => texts(app)).toEqual([cue]);

    app.model.releaseAll();
    await expect
      .poll(async () => (await storedExchanges(app))[0].messages)
      .toHaveLength(5);
    const [first, second] = await storedExchanges(app);
    expect(first.messages[4].content).toBe('How big was the boat?');
    expect(second.messages).toMatchObject([{ content: cue }]);
    await app.settle();
    expect(await texts(app)).toEqual([cue]);

    // nor does the next Question build on it
    await say(app, 'I crossed the bridge.');
    await expect.poll(() => app.model.chats.length).toBe(3);
    expect(JSON.stringify(app.model.chats[2].body)).not.toContain('boat');
  },
);

for (const { id, name, plan, act } of [
  {
    id: 'no-message',
    name: 'a text Exchange',
    plan: { replies: 1 },
    act: async (app: App): Promise<void> => void (await reply(app, 'A boat.')),
  },
  {
    id: 'no-message-rating',
    name: 'a rating',
    plan: { inputType: 'scale' as const },
    act: (app: App): Promise<void> => rate(app, 4),
  },
  {
    id: 'no-message-limit',
    name: 'an Exchange with its last reply',
    plan: { replies: 1, replyLimit: 1 },
    act: (app: App): Promise<void> => say(app, 'A boat.'),
  },
]) {
  test(
    `without a closing message, the participant can still end ${name}`,
    { annotation: covers(`interview/done/${id}`) },
    async ({ app }) => {
      const prepared = await prepare(
        app,
        oneInteraction({ ...plan, messageOnComplete: '' }, {}),
      );
      await enter(app, prepared);
      await act(app);
      await expect
        .poll(async () => (await storedExchanges(app))[0].completed)
        .toBe(true);
      const done = app.page.getByRole('button', { name: 'Done' });
      await done.click();
      const [, { cue }] = prepared.protocol.interactions[0].exchanges;
      await expect.poll(() => texts(app)).toEqual([cue]);
    },
  );
}

// ------------------------------------------------------------------- writing

test(
  'Enter that confirms a word of an input method does not send the reply',
  { annotation: covers('interview/text/input-method') },
  async ({ app }) => {
    const { page } = app;
    await enter(app, await prepare(app, oneInteraction({ replies: 3 })));
    // the word is still underlined when Enter is pressed, which confirms it
    await compose(page, ['み', 'みず', 'みずうみ'], 'みずうみ', 'Enter');
    await app.settle();
    await expect(messageBox(app)).toHaveValue('みずうみ');
    expect(await chat(app)).toHaveLength(1);
  },
);

test(
  'a reply that is being written stays when an answer comes, and goes with its Exchange',
  { annotation: covers('interview/text/draft', 'interview/text/draft-ended') },
  async ({ app }) => {
    const { page } = app;
    const prepared = await prepare(
      app,
      oneInteraction({ replies: 1 }, { replies: 1 }),
    );
    await enter(app, prepared);
    app.model.hold();
    await say(app, 'I saw a boat.');
    await messageBox(app).pressSequentially('It was ');
    app.model.releaseAll();
    await expect(doneButton(app)).toBeVisible();
    await expect(messageBox(app)).toHaveValue('It was ');
    await page.keyboard.type('red');
    await expect(messageBox(app)).toHaveValue('It was red');

    await doneButton(app).click();
    const [, { cue }] = prepared.protocol.interactions[0].exchanges;
    await expect.poll(() => texts(app)).toEqual([cue]);
    await expectCase('interview/text/draft-ended', () =>
      expect(messageBox(app)).toHaveValue(''),
    );
  },
);

test(
  'HTML in replies and Questions is shown as text, and Markdown never loads or runs anything',
  { annotation: covers('paper/i5/normal', 'interview/text/markup') },
  async ({ app }) => {
    const { page } = app;
    await enter(app, await prepare(app, oneInteraction({ replies: 5 })));
    const html =
      'One <b>two</b><img src="x" onerror="window.ran = 1"><script>window.ran = 2</script><iframe src="https://example.org"></iframe>';
    app.model.next(html);
    await reply(app, html);
    expect((await chat(app)).slice(1)).toEqual([
      { from: 'You', text: html },
      { from: 'bot', text: html },
    ]);

    app.model.next(
      'See **this**: ![a picture](https://example.org/picture.png)',
    );
    await reply(app, 'Yes.');
    const answer = page.locator('p', { hasText: /^See this:/ }).last();
    await expect(answer.locator('strong')).toHaveText('this');
    expect(
      await answer
        .getByRole('img', { name: 'a picture' })
        .evaluate((image: HTMLImageElement) => image.naturalWidth),
    ).toBe(0);
    expect(await page.evaluate(() => 'ran' in window)).toBe(false);
    expect(app.noted()).toMatchObject({ opened: [], refused: [] });
  },
);

/** Lets the Interviewer send a link, and clicks on it or on its text. */
async function follow(app: App, address: string): Promise<void> {
  const link = app.page.getByText('here');
  const before = await link.count();
  app.model.next(`Look [here](${address}).`);
  await reply(app, 'I have a map.');
  // the app may stop the page from leaving, for which Playwright would wait
  await link.nth(before).click({ noWaitAfter: true });
  await app.settle();
}

test(
  'a link in a Question opens in the browser, and the interview stays',
  { annotation: covers('interview/text/links') },
  async ({ app }) => {
    await enter(app, await prepare(app, oneInteraction({ replies: 5 })));
    await follow(app, 'https://example.org/lake');
    expect(app.noted().opened).toEqual(['https://example.org/lake']);
    expect(await chat(app)).toHaveLength(3);
  },
);

test(
  'a link without a web address leads nowhere',
  { annotation: covers('interview/text/links-inside') },
  async ({ app }) => {
    await enter(app, await prepare(app, oneInteraction({ replies: 5 })));
    const addresses = ['#lake', 'lake.html', 'javascript:window.ran=1'];
    for (const [n, address] of addresses.entries()) {
      await follow(app, address);
      expect(await chat(app), address).toHaveLength(3 + 2 * n);
    }
    expect(await app.page.evaluate(() => 'ran' in window)).toBe(false);
    expect(app.noted().opened).toEqual([]);
  },
);

// -------------------------------------------------------------------- rating

test(
  'a rating can be given with the keyboard, and has to be chosen',
  { annotation: covers('interview/rating/keyboard', 'interview/rating/none') },
  async ({ app }) => {
    const { page } = app;
    await enter(
      app,
      await prepare(app, oneInteraction({ inputType: 'scale' })),
    );
    const submit = page.getByRole('button', { name: 'Submit' });
    await expect(submit).toBeDisabled();
    await page.getByRole('radio', { name: '1' }).focus();
    for (const key of ['Space', 'ArrowDown', 'ArrowDown', 'ArrowUp']) {
      await page.keyboard.press(key);
    }
    await expect(page.getByRole('radio', { name: '2' })).toBeChecked();
    await submit.focus();
    await page.keyboard.press('Enter');
    await expect(doneButton(app)).toBeVisible();
    const [{ messages }] = await storedExchanges(app);
    expect(messages.slice(1)).toMatchObject([
      { content: '2', inputType: 'scale', keys: { length: 4 } },
    ]);
    expect(messages[1].keys.map(({ key }) => key)).toEqual([
      '1',
      '2',
      '3',
      '2',
    ]);
  },
);

// -------------------------------------------------------------- what is there

test(
  'an Interaction without Exchanges goes from its instructions to its closing message',
  { annotation: covers('interview/interaction/no-exchanges') },
  async ({ app }) => {
    const { page } = app;
    const prepared = await prepare(app, oneInteraction());
    await expect(page.getByRole('link', { name: 'Start' })).toBeVisible();
    await page.getByRole('link', { name: 'Start' }).click();
    await page.getByRole('button', { name: 'Start' }).click();
    const [{ participantInstructionsOnComplete }] =
      prepared.protocol.interactions;
    await expect(
      page.getByText(participantInstructionsOnComplete),
    ).toBeVisible();
    expect(await storedInteractions(app)).toMatchObject([{ completed: true }]);
  },
);

test(
  'an Interaction that is gone, and an Exchange that this version cannot show',
  {
    annotation: covers(
      'interview/interaction/not-found',
      'interview/interaction/unknown-input',
    ),
  },
  async ({ app }) => {
    const { page } = app;
    const prepared = await prepare(app, oneInteraction({ cue: 'Hello!' }));
    const [{ id, participantId }] = await app.database.all(
      'SELECT id, participantId FROM interaction',
    );
    const screen = (interactionId: unknown): string =>
      `/experiments/${prepared.id}/participants/${participantId}/interactions/${interactionId}`;
    await goTo(app, screen('00000000-0000-4000-8000-000000000000'));
    await expect(page.getByText('Interaction Not Found')).toBeVisible();

    // as a later version could store it
    await app.database.change(`UPDATE exchange SET inputType = 'drawing'`);
    await goTo(app, screen(id));
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByText('Hello!')).toBeVisible();
    await expect(page.getByText('No Input')).toBeVisible();
    await expect(messageBox(app)).toBeHidden();
  },
);

test(
  'without an Interviewer, replies are kept and no model is asked',
  { annotation: covers('interview/text/no-interviewer') },
  async ({ app }) => {
    const prepared = await prepare(
      app,
      oneInteraction({ replies: 1, interviewer: null }, { replies: 1 }),
    );
    await enter(app, prepared);
    await say(app, 'I saw a boat.');
    await doneButton(app).click();
    const [, { cue }] = prepared.protocol.interactions[0].exchanges;
    await expect.poll(() => texts(app)).toEqual([cue]);
    const [{ messages }] = await storedExchanges(app);
    expect(messages[1].content).toBe('I saw a boat.');
    await expectCase('interview/text/no-interviewer', () =>
      expect(app.model.chats).toEqual([]),
    );
  },
);

test(
  'the screen never says that something was not found while it is loading',
  { annotation: covers('interview/interaction/loading') },
  async ({ app }) => {
    const { page } = app;
    const prepared = await prepare(
      app,
      oneInteraction({ replies: 1 }, { replies: 1 }),
    );
    await page.evaluate(() => {
      const seen: string[] = [];
      (window as unknown as { seen: string[] }).seen = seen;
      new MutationObserver(() => {
        const found = /[A-Z]\w+ Not Found/.exec(document.body.innerText);
        if (found && !seen.includes(found[0])) seen.push(found[0]);
      }).observe(document.body, { childList: true, subtree: true });
    });
    await enter(app, prepared);
    await reply(app, 'I saw a boat.');
    await doneButton(app).click();
    const [, { cue }] = prepared.protocol.interactions[0].exchanges;
    await expect.poll(() => texts(app)).toEqual([cue]);
    await expectCase('interview/interaction/loading', async () =>
      expect(
        await page.evaluate(
          () => (window as unknown as { seen: string[] }).seen,
        ),
      ).toEqual([]),
    );
  },
);

// ------------------------------------------------------------------- leaving

test(
  'who leaves before the start has not started',
  { annotation: covers('interview/leaving/before-the-start') },
  async ({ app }) => {
    const { page } = app;
    const prepared = await prepare(app, oneInteraction({ replies: 1 }));
    await page.getByRole('link', { name: 'Start' }).click();
    await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
    await page.getByRole('link', { name: 'Back' }).click();
    expect(await storedInteractions(app)).toMatchObject([
      { started: false, startedAt: null, exchanges: [{ started: false }] },
    ]);
    await enter(app, prepared);
  },
);

test(
  'a Question that comes while the participant is away is there on their return',
  {
    annotation: covers(
      'interview/leaving/while-waiting',
      'interview/leaving/while-waiting-reload',
      'channels/messages:changed/normal',
    ),
  },
  async ({ app }) => {
    const { page } = app;
    const prepared = await prepare(app, oneInteraction({ replies: 5 }));
    await enter(app, prepared);

    // back while the model is answering, …
    app.model.hold();
    await say(app, 'I saw a boat.');
    await page.getByRole('link', { name: 'Back' }).click();
    app.model.releaseAll();
    await resume(app, prepared);
    await expect.poll(() => chat(app)).toHaveLength(3);

    // … and the same with another page, which has not asked for anything
    app.model.hold();
    await say(app, 'It was red.');
    await expect.poll(() => app.model.chats.length).toBe(2);
    await app.reload();
    await expect.poll(() => chat(app)).toHaveLength(4);
    app.model.releaseAll();
    await expect
      .poll(async () => (await storedExchanges(app))[0].messages)
      .toHaveLength(5);
    await expect.poll(() => chat(app)).toHaveLength(5);
  },
);

test(
  'after quitting while the model was answering, the interview goes on with the next reply',
  { annotation: covers('interview/leaving/quit-while-waiting') },
  async ({ app }) => {
    const prepared = await prepare(app, oneInteraction({ replies: 5 }));
    await enter(app, prepared);
    app.model.hold();
    await say(app, 'I saw a boat.');
    await expect.poll(() => app.model.chats.length).toBe(1);
    await app.close();
    app.model.releaseAll();
    await app.open();
    await signIn(app);
    await goTo(app, `/experiments/${prepared.id}`);
    await resume(app, prepared);
    const [{ cue }] = prepared.protocol.interactions[0].exchanges;
    await expect.poll(() => texts(app)).toEqual([cue, 'I saw a boat.']);
    await reply(app, 'It was red.');
    expect(
      (app.model.chats[1].body?.messages as { content: string }[])
        .slice(-3)
        .map(({ content }) => content),
    ).toEqual([cue, 'I saw a boat.', 'It was red.']);
  },
);
