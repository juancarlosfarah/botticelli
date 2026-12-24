// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

import type { App } from '../app/app';
import { chat, doneButton, enter, resume, storedExchanges } from '../app/chat';
import { fromRowMenu, listRow } from '../app/pages';
import { type Prepared, onFullDisk, prepare } from '../app/prepare';
import { goTo } from '../app/screens';
import { test } from '../app/test';
import {
  record,
  recordButton,
  recordingTime,
  send,
  sendButton,
  sent,
  unsent,
  watchMicrophone,
} from '../app/voice';
import { oneInteraction } from '../experiments/plan';
import { covers } from '../matrix/matrix';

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

      // a moment later, the database knows what belongs together
      const [first, second] = replies.map(({ id }) => id);
      const folder = path.join(app.userData, 'saved_audios');
      const kept = async (): Promise<unknown[]> =>
        (await app.database.all('SELECT * FROM audio ORDER BY rowid')).map(
          ({ id, messageId, transcription, blobPath }) => {
            const copy = path.join(String(messageId), `${id}.webm`);
            const isThere = recordings(app).includes(copy);
            return {
              messageId,
              transcription,
              hasCopy: isThere && blobPath === path.join(folder, copy),
            };
          },
        );
      await expect.poll(kept).toEqual([
        { messageId: first, transcription: 'I heard a bell.', hasCopy: true },
        { messageId: second, transcription: 'Then a dog.', hasCopy: true },
        { messageId: second, transcription: 'And the wind.', hasCopy: true },
      ]);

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
      expect(await app.database.all('SELECT id FROM audio')).toEqual([stays]);
    },
  );

  test(
    'a recording that could not be deleted is not sent either',
    { annotation: covers('voice/failures/not-deleted') },
    async ({ app }) => {
      await begin(app);
      await record(app);
      await record(app);
      const [gone, stays] = await app.database.all<{ id: string }>(
        'SELECT id FROM audio ORDER BY rowid',
      );
      await onFullDisk(app, 'audio', async () => {
        await unsent(app)
          .first()
          .locator('xpath=following-sibling::button')
          .click();
        await expect(unsent(app)).toHaveCount(1);
        await app.settle();
      });
      await send(app, ' Only this.\n');
      expect(app.voiceCalls[0].input).toContain(stays.id);
      expect(app.voiceCalls.map(({ input }) => input).join()).not.toContain(
        gone.id,
      );
      expect(await app.takeErrors()).toEqual([]);
    },
  );

  test(
    'a recording that was not sent stays out of the next reply',
    { annotation: covers('voice/replies/not-sent') },
    async ({ app }) => {
      const byVoice = { inputType: 'voice', replies: 1 } as const;
      const prepared = await prepare(app, oneInteraction(byVoice, byVoice));
      await enter(app, prepared);
      await record(app);
      await send(app, ' I heard a bell.\n');
      await record(app);
      // the button beside the recordings, not the one in the message
      await app.page.getByRole('button', { name: 'Done' }).last().click();

      const [, { cue }] = prepared.protocol.interactions[0].exchanges;
      await expect(app.page.getByText(cue)).toBeVisible();
      await expect(unsent(app)).toHaveCount(0);
      await record(app);
      await send(app, ' And a dog.\n');
      await expect(sent(app)).toHaveCount(1);

      const [first, second] = (await storedExchanges(app)).map(
        ({ messages }) => messages.find(({ role }) => role === 'participant')!,
      );
      expect(
        await app.database.all(
          'SELECT messageId, transcription FROM audio ORDER BY rowid',
        ),
      ).toEqual([
        { messageId: first.id, transcription: 'I heard a bell.' },
        { messageId: null, transcription: '' },
        { messageId: second.id, transcription: 'And a dog.' },
      ]);
    },
  );

  test(
    'a recording that is made while another one is being sent stays',
    { annotation: covers('voice/replies/meanwhile') },
    async ({ app }) => {
      await begin(app);
      await record(app);
      const release = app.holdTranscripts();
      app.transcripts(' I heard a bell.\n');
      await sendButton(app).click();
      await expect(app.page.getByText('Wait a few seconds')).toBeVisible();
      await recordButton(app).click();
      await expect(recordingTime(app)).toBeVisible();
      await recordButton(app).click();
      await expect
        .poll(() => app.database.all('SELECT id FROM audio'))
        .toHaveLength(2);
      release();
      await expect(sent(app)).toHaveCount(1);
      await expect(unsent(app)).toHaveCount(1);
      await expect(app.page.getByText('Send 1 message')).toBeVisible();

      await send(app, ' And a dog.\n');
      const replies = (await storedExchanges(app))[0].messages.filter(
        ({ role }) => role === 'participant',
      );
      expect(replies.map(({ content }) => content)).toEqual([
        'I heard a bell.',
        'And a dog.',
      ]);
      expect(
        await app.database.all('SELECT messageId FROM audio ORDER BY rowid'),
      ).toEqual(replies.map(({ id }) => ({ messageId: id })));
    },
  );

  test(
    'a reply waits for the recording that is running',
    { annotation: covers('voice/replies/running') },
    async ({ app }) => {
      await begin(app);
      await record(app);
      await expect(sendButton(app)).toBeEnabled();
      await recordButton(app).click();
      await expect(recordingTime(app)).toBeVisible();
      await expect(sendButton(app)).toBeDisabled();
      await recordButton(app).click();
      await expect(unsent(app)).toHaveCount(2);
      await send(app, ' I heard a bell.\n', ' And a dog.\n');
      expect((await storedExchanges(app))[0].messages[1].content).toBe(
        'I heard a bell. And a dog.',
      );
    },
  );

  test(
    'the microphone is off once the participant has left',
    { annotation: covers('voice/replies/left') },
    async ({ app }) => {
      const prepared = await begin(app);
      const leave = (): Promise<void> =>
        app.page.getByRole('link', { name: 'Back' }).click();
      const microphone = await watchMicrophone(app);
      await recordButton(app).click();
      await expect(recordingTime(app)).toBeVisible();
      expect(await microphone.states()).toEqual(['live']);
      await leave();
      await expect.poll(microphone.states).toEqual(['ended']);

      // the same if the app gets the microphone only after that
      await resume(app, prepared);
      const slow = await watchMicrophone(app, { hasToWait: true });
      await recordButton(app).click();
      await expect.poll(slow.states).toEqual(['live']);
      await leave();
      await slow.allow();
      await expect.poll(slow.states).toEqual(['ended']);

      // what was not sent is not kept, as with a reply that is typed
      await resume(app, prepared);
      await expect(app.page.getByText('Click to record')).toBeVisible();
      await app.settle();
      expect(await app.database.all('SELECT * FROM audio')).toEqual([]);
      expect(recordings(app)).toEqual([]);
    },
  );

  test(
    'a double click on the microphone makes one recording',
    { annotation: covers('voice/replies/twice') },
    async ({ app }) => {
      await begin(app);
      const microphone = await watchMicrophone(app);
      // the app gets the microphone after the second click, or before it
      for (const [before, delay] of [0, 300].entries()) {
        await recordButton(app).dblclick({ delay });
        await expect(recordingTime(app)).toBeVisible();
        await recordButton(app).dblclick({ delay });
        await expect(unsent(app)).toHaveCount(before + 1);
        await expect(app.page.getByText('Click to record')).toBeVisible();
      }
      expect(await microphone.states()).toEqual(['ended', 'ended']);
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
      // earlier versions did not store which reply a recording belongs to
      await app.database.change('UPDATE audio SET messageId = NULL');
      // and kept one more file
      for (const { id } of await app.database.all('SELECT id FROM audio')) {
        const file = path.join(app.userData, 'saved_audios', `${id}.input`);
        fs.writeFileSync(file, 'the same once more');
      }
      await record(app);
      await send(app, ' And a dog.\n');
      // and what the database does not know may belong to another one
      const others = ['other-reply/other.webm', 'other.webm'];
      for (const file of others) {
        const other = path.join(app.userData, 'saved_audios', file);
        fs.mkdirSync(path.dirname(other), { recursive: true });
        fs.writeFileSync(other, 'another recording');
      }
      expect(recordings(app).length).toBeGreaterThan(others.length);
      await app.page.getByRole('link', { name: 'Back' }).click();
      await goTo(app, '/experiments');
      await fromRowMenu(app, protocol.name, 'Delete');
      await expect(listRow(app, protocol.name)).toBeHidden();
      await expect
        .poll(() => app.database.all('SELECT * FROM audio'))
        .toEqual([]);
      await expect
        .poll(() => recordings(app))
        .toEqual(others.map((file) => path.normalize(file)));
      expect(fs.readdirSync(path.join(app.userData, 'saved_audios'))).toEqual([
        'other-reply',
        'other.webm',
      ]);
    },
  );

  test(
    'recordings are deleted even if the app is quit at once',
    { annotation: covers('voice/replies/quit') },
    async ({ app }) => {
      const { id } = await begin(app);
      await record(app);
      await send(app, ' I heard a bell.\n');
      // so slowly that the app could have quit long before
      await app.electron.evaluate(() => {
        const { appRequire } = (
          globalThis as unknown as {
            __botticelliE2E: { appRequire: NodeRequire };
          }
        ).__botticelliE2E;
        const files = appRequire('fs/promises');
        const { unlink } = files;
        files.unlink = async (file: string): Promise<void> => {
          await new Promise((resolve) => setTimeout(resolve, 300));
          await unlink(file);
        };
      });
      const answer = app.request('experiment:delete:one', { id });
      answer.catch(() => undefined);
      await expect
        .poll(() => app.database.all('SELECT id FROM audio'))
        .toEqual([]);
      expect(recordings(app)).not.toEqual([]);
      await app.close();
      expect(recordings(app)).toEqual([]);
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
      await expect(app.page.getByRole('alert')).toContainText(
        'could not be turned into text',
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
    'the participant is told if a recording or the reply cannot be stored',
    {
      annotation: covers(
        'voice/failures/recording-not-stored',
        'voice/failures/reply-not-stored',
      ),
    },
    async ({ app }) => {
      const alert = app.page.getByRole('alert');
      await begin(app);
      await onFullDisk(app, 'audio', async () => {
        await recordButton(app).click();
        await expect(recordingTime(app)).toBeVisible();
        await recordButton(app).click();
        await expect(alert).toContainText('recording could not be stored');
      });
      await expect(unsent(app)).toHaveCount(0);
      expect(recordings(app)).toEqual([]);

      await record(app);
      await expect(alert).toBeHidden();
      await onFullDisk(app, 'message', async () => {
        app.transcripts(' I heard a bell.\n');
        await sendButton(app).click();
        await expect(alert).toContainText('message could not be sent');
      });
      await expect(unsent(app)).toHaveCount(1);
      await send(app, ' I heard a bell.\n');
      await expect(alert).toBeHidden();
      expect((await storedExchanges(app))[0].messages[1].content).toBe(
        'I heard a bell.',
      );
    },
  );

  test(
    'a reply is kept if its recording cannot be linked to it',
    { annotation: covers('voice/failures/not-linked') },
    async ({ app }) => {
      await begin(app);
      await record(app);
      await app.database.change(
        `CREATE TRIGGER full BEFORE UPDATE OF messageId ON audio
           BEGIN SELECT RAISE(ABORT, 'database or disk is full'); END`,
      );
      await send(app, ' I heard a bell.\n');
      await expect(sent(app)).toHaveCount(1);
      await expect(app.page.getByRole('alert')).toBeHidden();
      expect((await storedExchanges(app))[0].messages[1].content).toBe(
        'I heard a bell.',
      );
      await expect.poll(() => app.log).toContain('database or disk is full');
    },
  );

  test(
    'what was said until the microphone was unplugged is kept',
    { annotation: covers('voice/failures/unplugged') },
    async ({ app }) => {
      await begin(app);
      const microphone = await watchMicrophone(app);
      await recordButton(app).click();
      await expect(recordingTime(app)).toBeVisible();
      await microphone.unplug();
      await expect(unsent(app)).toHaveCount(1);
      await expect(app.page.getByText('Click to record')).toBeVisible();
      // another one can be plugged in
      await record(app);
      await send(app, ' I heard a bell.\n', ' And a dog.\n');
      expect((await storedExchanges(app))[0].messages[1].content).toBe(
        'I heard a bell. And a dog.',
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
      await expect(app.page.getByRole('alert')).toContainText(
        'microphone could not be used',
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
    await expect(app.page.getByRole('alert')).toContainText(
      'could not be turned into text',
    );
    await expect(unsent(app)).toHaveCount(1);
    expect(app.model.chats).toEqual([]);
  },
);
