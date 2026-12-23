// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { type Locator, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

import type { App } from '../app/app';
import { chat, doneButton, enter, resume, storedExchanges } from '../app/chat';
import { fromRowMenu, listRow } from '../app/pages';
import { type Prepared, prepare } from '../app/prepare';
import { goTo } from '../app/screens';
import { test } from '../app/test';
import { oneInteraction } from '../experiments/plan';
import { covers, knownBug } from '../matrix/matrix';

/**
 * Replies by voice. Chromium plays a fake microphone, and `voiceTools.cjs`
 * plays the two programs that turn a recording into text, so these tests
 * check everything but the quality of the text.
 */
const PLAN = oneInteraction({
  cue: 'What did you hear?',
  inputType: 'voice',
  replies: 2,
  replyLimit: 3,
  messageOnComplete: 'Thank you for listening.',
});

const recordButton = ({ page }: App): Locator =>
  page.getByRole('button', { name: 'recording' });
const sendButton = ({ page }: App): Locator =>
  page.getByRole('button', { name: 'send' });
/** The recordings that wait to be sent, each with a button to delete it. */
const unsent = ({ page }: App): Locator =>
  page.locator('ul').last().locator('audio');
/** The players in the chat. */
const sent = ({ page }: App): Locator =>
  page.locator('audio:has(source[type="audio/wav"])');

/** Records for a second. */
async function record(app: App): Promise<void> {
  const before = await unsent(app).count();
  await recordButton(app).click();
  await expect(app.page.getByText('Recording: 1s')).toBeVisible();
  await recordButton(app).click();
  await expect(unsent(app)).toHaveCount(before + 1);
}

/** Sends what was recorded, and waits for the answer. */
async function send(app: App, ...transcripts: string[]): Promise<void> {
  const { length } = app.model.chats;
  app.transcripts(...transcripts);
  await sendButton(app).click();
  await expect.poll(() => app.model.chats.length).toBe(length + 1);
  await expect(unsent(app)).toHaveCount(0);
  await app.settle();
}

/** The app's folder for recordings: every file, by its path in there. */
function recordings(app: App): string[] {
  const folder = path.join(app.userData, 'saved_audios');
  if (!fs.existsSync(folder)) return [];
  return fs
    .readdirSync(folder, { recursive: true })
    .map(String)
    .filter((file) => fs.statSync(path.join(folder, file)).isFile())
    .sort();
}

const begin = async (app: App): Promise<Prepared> => {
  const prepared = await prepare(app, PLAN);
  await enter(app, prepared);
  return prepared;
};

test.describe('with everything that voice input needs', () => {
  test.use({ appOptions: { voice: { programs: true, model: true } } });

  test(
    'what was said is the reply, like one that was typed',
    {
      annotation: covers(
        'voice/replies/normal',
        'voice/replies/several',
        'voice/replies/linked',
        'voice/replies/done',
      ),
    },
    async ({ app }) => {
      await begin(app);
      await expect(app.page.getByText('Record some messages')).toBeVisible();
      await expect(sendButton(app)).toBeDisabled();
      await record(app);
      await expect(app.page.getByText('Send 1 message')).toBeVisible();
      // whisper.cpp writes one line for each segment
      await send(app, ' I heard\n a bell.\n');
      await expect(sent(app)).toHaveCount(1);

      await record(app);
      await record(app);
      await expect(app.page.getByText('Send 2 messages')).toBeVisible();
      await send(app, ' Then a dog.\n', ' And the wind.\n');
      await expect(sent(app)).toHaveCount(3);

      const [exchange] = await storedExchanges(app);
      const replies = exchange.messages.filter(
        ({ role }) => role === 'participant',
      );
      expect(
        replies.map(({ content, inputType }) => [content, inputType]),
      ).toEqual([
        ['I heard a bell.', 'voice'],
        ['Then a dog. And the wind.', 'voice'],
      ]);
      const { body } = app.model.chats[1];
      const { messages } = body as { messages: { content: string }[] };
      expect(messages.map(({ content }) => content)).toEqual(
        expect.arrayContaining(replies.map(({ content }) => content)),
      );

      // each program got the recording, in the format that it needs
      expect(app.voiceCalls.map(({ program }) => program)).toEqual(
        Array(3).fill(['ffmpeg', 'whisper-cli']).flat(),
      );
      const WEBM = '1a45dfa3';
      const [convert, understand] = app.voiceCalls;
      expect(convert).toMatchObject({ begins: WEBM });
      expect(convert.bytes).toBeGreaterThan(1_000);
      expect(convert.args.join(' ')).toMatch(/ -ac 1 -ar 16000 .* wav /);
      expect(understand.input).toBe(convert.args[convert.args.length - 1]);
      expect(understand.args.join(' ')).toMatch(
        /ggml-base\.bin -f .* -l auto /,
      );

      // the database knows what belongs together
      const rows = await app.database.all('SELECT * FROM audio ORDER BY rowid');
      expect(rows).toHaveLength(3);
      const [first, second] = replies.map(({ id }) => id);
      await knownBug('recordings-lose-their-reply', () =>
        expect(rows.map(({ messageId }) => messageId)).toEqual([
          first,
          second,
          second,
        ]),
      );
      await knownBug('recordings-lose-their-reply', () =>
        expect(rows.map(({ transcription }) => transcription)).toEqual([
          'I heard a bell.',
          'Then a dog.',
          'And the wind.',
        ]),
      );

      await expect(
        app.page.getByText('Thank you for listening.'),
      ).toBeVisible();
      await doneButton(app).click();
      await expect
        .poll(async () => (await storedExchanges(app))[0].dismissed)
        .toBe(true);
    },
  );

  test(
    'a recording can be deleted instead of sent',
    { annotation: covers('voice/replies/removed') },
    async ({ app }) => {
      await begin(app);
      await record(app);
      await record(app);
      const [gone, stays] = await app.database.all<{ id: string }>(
        'SELECT id FROM audio ORDER BY rowid',
      );
      await unsent(app)
        .first()
        .locator('xpath=following-sibling::button')
        .click();
      await expect(unsent(app)).toHaveCount(1);
      await expect
        .poll(() => recordings(app).filter((file) => file.includes(gone.id)))
        .toEqual([]);
      await send(app, ' Only this.\n');
      expect(app.voiceCalls[0].input).toContain(stays.id);
      expect((await storedExchanges(app))[0].messages[1].content).toBe(
        'Only this.',
      );
      await knownBug('deleted-recording-stays-listed', async () =>
        expect(await app.database.all('SELECT id FROM audio')).toEqual([stays]),
      );
    },
  );

  test(
    'a recording without words is a reply that says so',
    { annotation: covers('voice/replies/empty') },
    async ({ app }) => {
      await begin(app);
      await record(app);
      await send(app, '\n');
      expect((await storedExchanges(app))[0].messages[1].content).toBe(
        '[empty transcription]',
      );
    },
  );

  test(
    'a recording ends by itself after 30 seconds',
    { annotation: covers('voice/replies/limit') },
    async ({ app }) => {
      await begin(app);
      // the seconds of the page go by faster, and are counted
      await app.page.evaluate(() => {
        const { setInterval } = window;
        Object.assign(window, {
          seconds: 0,
          setInterval: (callback: () => void, ms: number) =>
            setInterval(() => {
              Object.assign(window, {
                seconds: (window as unknown as { seconds: number }).seconds + 1,
              });
              callback();
            }, ms / 20),
        });
      });
      await recordButton(app).click();
      await expect(unsent(app)).toHaveCount(1);
      await expect(app.page.getByText('Click to record')).toBeVisible();
      const seconds = await app.page.evaluate(
        () => (window as unknown as { seconds: number }).seconds,
      );
      // a few more go by while the page is drawn, as they are so short here
      expect(seconds).toBeGreaterThanOrEqual(30);
      expect(seconds).toBeLessThan(45);
    },
  );

  test(
    'what was said can be read after coming back',
    { annotation: covers('voice/replies/coming-back') },
    async ({ app }) => {
      const prepared = await begin(app);
      await record(app);
      await send(app, ' I heard a bell.\n');
      await app.page.getByRole('link', { name: 'Back' }).click();
      await resume(app, prepared);
      await expect
        .poll(async () => (await chat(app)).slice(0, 2))
        .toEqual([
          { from: 'bot', text: 'What did you hear?' },
          { from: 'You', text: 'I heard a bell.' },
        ]);
      await expect(app.page.getByText('Click to record')).toBeVisible();
    },
  );

  test(
    'recordings are deleted with their interview',
    { annotation: covers('voice/replies/deleted') },
    async ({ app }) => {
      const { protocol } = await begin(app);
      await record(app);
      await send(app, ' I heard a bell.\n');
      expect(recordings(app)).not.toEqual([]);
      await app.page.getByRole('link', { name: 'Back' }).click();
      await goTo(app, '/experiments');
      await fromRowMenu(app, protocol.name, 'Delete');
      await expect(listRow(app, protocol.name)).toBeHidden();
      await expect
        .poll(() => app.database.all('SELECT * FROM audio'))
        .toEqual([]);
      await knownBug('recordings-outlive-interviews', () =>
        expect(recordings(app)).toEqual([]),
      );
    },
  );

  test(
    'the participant is told if a recording cannot be understood',
    { annotation: covers('voice/failures/program') },
    async ({ app }) => {
      await begin(app);
      await record(app);
      app.transcripts({ error: 'error: failed to read the audio' });
      await sendButton(app).click();
      await expect.poll(() => app.voiceCalls.length).toBe(2);
      await knownBug('voice-failure-silent', () =>
        expect(app.page.getByRole('alert')).toContainText(
          'could not be turned into text',
          { timeout: 2_000 },
        ),
      );
      // nothing is lost: it can be sent again
      await expect(unsent(app)).toHaveCount(1);
      expect((await storedExchanges(app))[0].messages).toHaveLength(1);
      await send(app, ' Now it works.\n');
      expect((await storedExchanges(app))[0].messages[1].content).toBe(
        'Now it works.',
      );
    },
  );

  test(
    'the participant is told if there is no microphone',
    { annotation: covers('voice/failures/no-microphone') },
    async ({ app }) => {
      await begin(app);
      await app.page.evaluate(() => {
        navigator.mediaDevices.getUserMedia = (): Promise<never> =>
          Promise.reject(
            new DOMException('Permission denied', 'NotAllowedError'),
          );
      });
      await recordButton(app).click();
      await knownBug('voice-failure-silent', () =>
        expect(app.page.getByRole('alert')).toContainText(
          'microphone could not be used',
          { timeout: 2_000 },
        ),
      );
      await expect(app.page.getByText('Click to record')).toBeVisible();
    },
  );
});

test(
  'the participant is told if this copy cannot turn recordings into text',
  { annotation: covers('voice/failures/no-programs') },
  async ({ app }) => {
    await begin(app);
    await record(app);
    await sendButton(app).click();
    await expect.poll(() => app.log).toContain('Voice input is not set up');
    await knownBug('voice-failure-silent', () =>
      expect(app.page.getByRole('alert')).toContainText(
        'could not be turned into text',
        { timeout: 2_000 },
      ),
    );
    await expect(unsent(app)).toHaveCount(1);
    expect(app.model.chats).toEqual([]);
  },
);
