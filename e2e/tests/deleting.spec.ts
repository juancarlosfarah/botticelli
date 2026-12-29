// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { Locator } from '@playwright/test';

import type { App } from '../app/app';
import { on } from '../app/earlier';
import { make } from '../app/make';
import { KINDS, askToDelete, deleteRow, listRow, main } from '../app/pages';
import { goTo, signIn } from '../app/screens';
import { expect, test } from '../app/test';
import { translations } from '../checks/translations';
import { covers } from '../matrix/matrix';

/**
 * The question that the app asks before it deletes something. What goes after
 * a "yes" is tested in `storage.spec.ts`.
 */

const rows = (app: App): Locator => main(app).locator('tbody > tr');
const button = (dialog: Locator, name: string): Locator =>
  dialog.getByRole('button', { name, exact: true });

test.describe('with something in every list', () => {
  test.use(on('june-2025'));

  /** Signs in and opens the list, in which this row can be deleted. */
  async function openExperiments(app: App): Promise<Locator> {
    await app.database.change("UPDATE setting SET language = 'en'");
    await signIn(app);
    await goTo(app, '/experiments');
    return listRow(app, 'A walk around the lake');
  }

  /** What the question says will go too. In the other lists, nothing does. */
  const GOES_TOO: Record<string, string> = {
    '/experiments':
      'Its interviews and their recordings will be deleted with it.',
    '/simulations': 'Its Interactions will be deleted with it.',
    '/interactions':
      'Its Exchanges, messages and recordings will be deleted with it.',
    '/exchanges': 'Its messages and recordings will be deleted with it.',
  };

  /** The lists in which every participant has entries of the same names. */
  const OF_PARTICIPANTS = ['/interactions', '/exchanges'];

  /** Reads the question about the first entry of each list, and cancels. */
  async function expectQuestions(
    app: App,
    said = (text: string): string => text,
  ): Promise<void> {
    await signIn(app);
    const before = await app.database.everything();
    const paths = KINDS.map(({ path }) => path);
    for (const path of [...paths, ...OF_PARTICIPANTS]) {
      await goTo(app, path);
      const row = rows(app).first();
      const name = await row.locator('td').nth(1).innerText();
      const participant = await row.locator('td').nth(-2).innerText();
      const question = await askToDelete(app, row, said('Delete'));
      await expect(question, path).toHaveAccessibleName(
        said('Delete “{{name}}”?').replace('{{name}}', name),
      );
      await expect(question, path).toHaveAccessibleDescription(
        [
          OF_PARTICIPANTS.includes(path) ? 'Participant: {{name}}' : '',
          GOES_TOO[path],
          'This cannot be undone.',
        ]
          .filter(Boolean)
          .map(said)
          .join(' ')
          .replace('{{name}}', participant),
      );
      await expect(question.getByRole('button')).toHaveText([
        said('Delete'),
        said('Cancel'),
      ]);
      await app.page.keyboard.press('Escape');
      await expect(question).toBeHidden();
    }
    await app.settle();
    expect(await app.database.everything()).toEqual(before);
  }

  test(
    'the question names the entry and says what goes with it',
    {
      annotation: covers(
        'screens/deleting/normal',
        'screens/deleting/experiment',
        'screens/deleting/simulation',
        'screens/deleting/interaction',
        'screens/deleting/exchange',
      ),
    },
    async ({ app }) => {
      await app.database.change("UPDATE setting SET language = 'en'");
      await expectQuestions(app);
    },
  );

  test(
    'the question says whose Interaction or Exchange it is',
    { annotation: covers('screens/deleting/participant') },
    async ({ app }) => {
      await app.database.change("UPDATE setting SET language = 'en'");
      await signIn(app);
      const [robin, kim] = ['Robin Example', 'Kim Example'];
      const [interview, lake] = ['An interview', 'The lake'];
      const rowOf = (participant: string, name: string): Locator =>
        listRow(app, name).filter({ hasText: participant });
      const expectWhose = async (...participants: string[]): Promise<void> => {
        for (const [i, name] of [interview, lake].entries()) {
          await goTo(app, OF_PARTICIPANTS[i]);
          for (const participant of participants) {
            const question = await askToDelete(app, rowOf(participant, name));
            await expect(question).toHaveAccessibleName(`Delete “${name}”?`);
            await expect(question.getByText('Participant: ')).toHaveText(
              `Participant: ${participant}`,
            );
            await button(question, 'Cancel').click();
            await expect(question).toBeHidden();
          }
        }
      };
      await expectWhose(robin, kim);

      // the one that it names is the one that goes
      await deleteRow(app, rowOf(kim, lake));
      await expect(rowOf(kim, lake)).toBeHidden();
      await expect(rowOf(robin, lake)).toBeVisible();
      const left = await app.database.all(
        `SELECT agent.name FROM exchange
          JOIN interaction ON interaction.id = exchange.interactionId
          JOIN agent ON agent.id = interaction.participantId
          WHERE exchange.name = ?`,
        lake,
      );
      expect(left).toEqual([{ name: robin }]);

      await app.database.change(
        `UPDATE interaction SET participantId = NULL
          WHERE participantId = (SELECT id FROM agent WHERE name = '${robin}')`,
      );
      await expectWhose('—');
    },
  );

  test(
    'who has chosen French is asked in French',
    { annotation: covers('screens/deleting/french') },
    async ({ app }) => {
      // as the researcher of this database had
      const french = translations('fr');
      await expectQuestions(app, (text) => french[text]);
    },
  );

  test(
    'whoever does not press "Delete" deletes nothing',
    {
      annotation: covers(
        'screens/deleting/cancel',
        'screens/deleting/escape',
        'screens/deleting/beside',
      ),
    },
    async ({ app }) => {
      const { page } = app;
      const row = await openExperiments(app);
      const before = await app.database.everything();
      const ways: Record<string, (question: Locator) => Promise<void>> = {
        Cancel: (question) => button(question, 'Cancel').click(),
        Escape: () => page.keyboard.press('Escape'),
        'a click below the question': async (question) => {
          const box = await question.boundingBox();
          const { x, y, width, height } = box as NonNullable<typeof box>;
          await page.mouse.click(x + width / 2, y + height + 10);
        },
      };
      for (const [way, leave] of Object.entries(ways)) {
        await test.step(way, async () => {
          const question = await askToDelete(app, row);
          await leave(question);
          await expect(question).toBeHidden();
          await app.settle();
          await expect(row).toBeVisible();
          expect(await app.database.everything()).toEqual(before);
        });
      }
    },
  );

  test(
    'Enter opens the question and cancels it, unless "Delete" has the focus',
    { annotation: covers('screens/deleting/enter') },
    async ({ app }) => {
      const { page } = app;
      const row = await openExperiments(app);
      const before = await app.database.everything();
      const question = page.getByRole('alertdialog');
      const entry = (name: string): Locator =>
        page.getByRole('menuitem', { name, exact: true });
      const ask = async (): Promise<void> => {
        await page.keyboard.press('Enter');
        await expect(entry('Edit')).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(entry('Delete')).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(button(question, 'Cancel')).toBeFocused();
      };
      await row.getByRole('button').last().focus();
      await ask();
      await page.keyboard.press('Enter');
      await expect(question).toBeHidden();
      await app.settle();
      await expect(row).toBeVisible();
      expect(await app.database.everything()).toEqual(before);

      // the button of the row has the focus again
      await ask();
      await page.keyboard.press('Tab');
      await expect(button(question, 'Delete')).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(row).toBeHidden();
    },
  );

  test(
    'the second click of a double click does nothing in the dialogs',
    { annotation: covers('screens/deleting/double-click') },
    async ({ app }) => {
      const { page } = app;
      const row = await openExperiments(app);
      const before = await app.database.everything();
      const dialog = page.getByRole('alertdialog');
      /** The second click, as if this button were where the first one was. */
      const secondClickOn = async (name: string): Promise<void> => {
        await button(dialog, name).hover();
        await page.mouse.down({ clickCount: 2 });
        await page.mouse.up({ clickCount: 2 });
      };
      const expectStill = async (text: string): Promise<void> => {
        await app.settle();
        await expect(dialog).toContainText(text);
        expect(await app.database.everything()).toEqual(before);
      };
      await row.getByRole('button').last().click();
      await page
        .getByRole('menuitem', { name: 'Delete', exact: true })
        .dblclick();
      await expectStill('This cannot be undone.');
      await secondClickOn('Delete');
      await expectStill('This cannot be undone.');
      await button(dialog, 'Cancel').click();

      await goTo(app, '/triggers');
      await deleteRow(app, listRow(app, 'A bird'));
      await secondClickOn('Close');
      await expectStill('This cannot be deleted because it is still in use.');
    },
  );
});

/** How much of a text one would have to scroll to, in pixels. */
const hidden = (text: Locator): Promise<number> =>
  text.evaluate(
    ({ scrollHeight, scrollTop, clientHeight }) =>
      scrollHeight - scrollTop - clientHeight,
  );

test(
  'long names can be read to their end, and hide nothing else',
  { annotation: covers('screens/deleting/name') },
  async ({ app }) => {
    const { page } = app;
    const [name, participant] = ['Schifffahrt', 'Wanderung'].map(
      (word) => `<b>"A"</b> & {{name}} $t(Cancel) ${word.repeat(200)}`,
    );
    await make.experiment(app, 'A walk', {
      interactionTemplates: [await make.interactionTemplate(app, name)],
      participants: [await make.participant(app, participant)],
    });
    await signIn(app);
    await goTo(app, '/interactions');
    await app.electron.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setContentSize(600, 400),
    );
    const question = await askToDelete(app, rows(app));
    const title = question.getByRole('heading');
    const whose = question.getByText('Participant: ');
    await expect(title).toHaveText(`Delete “${name}”?`);
    await expect(whose).toHaveText(`Participant: ${participant}`);
    expect(
      await hidden(question.getByText('This cannot be undone.')),
    ).toBeLessThan(2);
    for (const text of ['Cancel', 'Delete']) {
      await expect(button(question, text)).toBeInViewport({ ratio: 1 });
    }
    for (const text of [title, whose]) {
      // two lines show at least, and the window's header does not cover them
      const box = await text.boundingBox();
      expect(box?.height).toBeGreaterThan(48);
      await text.hover({ position: { x: 1, y: 1 } });
      expect(await hidden(text)).toBeGreaterThan(100);
      await page.mouse.wheel(0, 100_000);
      await expect.poll(() => hidden(text)).toBeLessThan(2);
    }
    await button(question, 'Cancel').click();

    await app.database.change("UPDATE interaction SET name = ''");
    await goTo(app, '/support');
    await goTo(app, '/interactions');
    await askToDelete(app, rows(app));
    await expect(title).toHaveText('Delete “—”?');
  },
);
