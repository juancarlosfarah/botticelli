// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { Locator } from '@playwright/test';

import type { App } from '../app/app';
import { chooseNeeded, makeNeeded } from '../app/build';
import type { Row } from '../app/database';
import { make } from '../app/make';
import {
  KINDS,
  type Kind,
  type TextField,
  cut,
  field,
  fromRowMenu,
  idFromAddress,
  listRow,
  main,
  openNewForm,
  save,
  shown,
} from '../app/pages';
import { goTo, signIn, signOut } from '../app/screens';
import { expect, test } from '../app/test';
import { covers } from '../matrix/matrix';

/**
 * The lists, forms and pages of everything that a researcher sets up. The ten
 * kinds work alike, so each goes through the same steps, and what the screen
 * says is compared with the database every time.
 */
const FIRST = 'Quotes: "double", \'single\' — and <b>no HTML</b> & Ünïcödé';
const SECOND = 'Второй. 第二。 الثاني. {{braces}} %s \\n 👩‍🔬';

/** Something for each field, with everything that could be mistaken. */
const texts = (fields: TextField[], about: string): Record<string, string> =>
  Object.fromEntries(
    fields.map(({ column, line }) => [
      column,
      line
        ? `${about} ${FIRST} ${SECOND}`
        : `${about}, ${column}.\n\n  ${FIRST}\n${SECOND}\n${'And on. '.repeat(
            500,
          )}`,
    ]),
  );

const stored = async (
  app: App,
  { table }: Kind,
  id: string,
): Promise<Row | undefined> =>
  (await app.database.all(`SELECT * FROM ${table} WHERE id = ?`, id))[0];

const heading = (app: App): Locator =>
  main(app).getByRole('heading', { level: 2 });

/** The page shows each text as it is, with nothing taken for HTML. */
async function expectPage(
  app: App,
  kind: Kind,
  values: Record<string, string>,
): Promise<void> {
  await expect(heading(app)).toHaveText(kind.headings.page);
  for (const { label, column, shown: onPage = label } of kind.fields) {
    await expect(shown(app, onPage)).toHaveText(values[column]);
    expect(await shown(app, onPage).textContent()).toBe(values[column]);
  }
}

const makers: Record<string, (typeof make)['experiment']> = {
  experiments: make.experiment,
  simulations: make.simulation,
  'interaction-templates': make.interactionTemplate,
  'exchange-templates': make.exchangeTemplate,
  triggers: make.trigger,
  'artificial-assistants': make.assistant,
  'artificial-evaluators': make.evaluator,
  'artificial-participants': make.artificialParticipant,
  'human-assistants': make.humanAssistant,
  'human-participants': make.participant,
};

for (const kind of KINDS) {
  test(
    `${kind.link}: made, read, changed and deleted`,
    {
      annotation: covers(
        'paper/i3/normal',
        `screens/${kind.id}/normal`,
        `screens/${kind.id}/delete`,
        `screens/${kind.id}-new/normal`,
        `screens/${kind.id}-page/normal`,
        `screens/${kind.id}-edit/normal`,
      ),
    },
    async ({ app }) => {
      const cutTo = (name: string): string => cut(name, kind.cutAt);
      const first = texts(kind.fields, 'First');
      const other = texts(kind.fields, 'Another');
      const changed = texts(kind.fields, 'Changed');
      await makeNeeded(app, kind);
      await signIn(app);

      const make = async (values: Record<string, string>): Promise<string> => {
        await openNewForm(app, kind);
        await expect(heading(app)).toHaveText(kind.headings.new);
        for (const { label, column } of kind.fields) {
          await field(app, label).fill(values[column]);
        }
        await chooseNeeded(app, kind);
        await save(app);
        return idFromAddress(app, kind.path);
      };

      const id = await test.step('make one', () => make(first));
      await test.step('its page shows what was stored', async () => {
        expect(await stored(app, kind, id)).toMatchObject(first);
        await expectPage(app, kind, first);
      });
      const otherId = await test.step('make another', () => make(other));

      await test.step('the list shows both and leads to their pages', async () => {
        await goTo(app, kind.path);
        await expect(main(app).locator('tbody > tr')).toHaveCount(2);
        await listRow(app, cutTo(first.name))
          .getByRole('link', { name: 'View' })
          .click();
        expect(await idFromAddress(app, kind.path)).toBe(id);
        await expectPage(app, kind, first);
      });

      await test.step('change it', async () => {
        await goTo(app, kind.path);
        await fromRowMenu(app, cutTo(first.name), 'Edit');
        await expect(heading(app)).toHaveText(kind.headings.edit);
        await expect(field(app, 'ID')).toHaveValue(id);
        await expect(field(app, 'ID')).toBeDisabled();
        for (const { label, column, onlyNew } of kind.fields) {
          if (onlyNew) continue;
          await expect(field(app, label)).toHaveValue(first[column]);
          await field(app, label).fill(changed[column]);
        }
        await save(app);
        expect(await idFromAddress(app, kind.path)).toBe(id);
        const now = Object.fromEntries(
          kind.fields.map(({ column, onlyNew }) => [
            column,
            (onlyNew ? first : changed)[column],
          ]),
        );
        await expectPage(app, kind, now);
        expect(await stored(app, kind, id)).toMatchObject(now);
        expect(await stored(app, kind, otherId)).toMatchObject(other);
      });

      await test.step('delete it, and nothing else', async () => {
        await goTo(app, kind.path);
        await fromRowMenu(app, cutTo(changed.name), 'Delete');
        await expect(listRow(app, cutTo(changed.name))).toHaveCount(0);
        await expect(listRow(app, cutTo(other.name))).toHaveCount(1);
        expect(await stored(app, kind, id)).toBeUndefined();
        expect(await stored(app, kind, otherId)).toMatchObject(other);
      });
    },
  );

  test(
    `${kind.link}: asked for one that does not exist`,
    {
      annotation: covers(
        `screens/${kind.id}-page/not-found`,
        `screens/${kind.id}-edit/not-found`,
      ),
    },
    async ({ app }) => {
      await signIn(app);
      const nothing = '00000000-0000-4000-8000-000000000000';
      await goTo(app, `${kind.path}/${nothing}`);
      await expect(main(app)).toHaveText(kind.notFound);
      // a page with another text in between
      await goTo(app, '/support');
      await expect(main(app)).toHaveText(/support/);
      await goTo(app, `${kind.path}/${nothing}/edit`);
      await expect(main(app)).toHaveText(kind.notFound);
      expect(await app.takeErrors()).toEqual([]);
    },
  );
}

test(
  'lists show nothing of another researcher',
  {
    annotation: covers(
      ...KINDS.map(({ id }) => `screens/${id}/other-researcher`),
    ),
  },
  async ({ app }) => {
    const other = { email: 'someone.else@example.org' };
    for (const [id, maker] of Object.entries(makers)) {
      await maker(app, `Mine ${id}`);
      await maker(app, `Theirs ${id}`, other);
    }
    await signIn(app);
    for (const { id, path, cutAt } of KINDS) {
      await goTo(app, path);
      await expect(listRow(app, cut(`Mine ${id}`, cutAt))).toBeVisible();
      await expect(main(app).locator('tbody > tr')).toHaveCount(1);
    }
  },
);

/** Keeps back what the interface asks for about one entry, until `act` ends. */
async function withLateAnswers(
  app: App,
  act: () => Promise<void>,
): Promise<void> {
  type Listener = (...args: unknown[]) => void;
  await app.electron.evaluate(({ ipcMain }) => {
    const late: (() => void)[] = [];
    const answerNow = ipcMain
      .eventNames()
      .map(String)
      .filter((name) => /^agent:get$|:get:one$/.test(name))
      .map((name) => {
        const [answer] = ipcMain.listeners(name) as Listener[];
        ipcMain.removeAllListeners(name);
        ipcMain.on(name, (...args) => late.push(() => answer(...args)));
        return (): void => {
          ipcMain.removeAllListeners(name);
          ipcMain.on(name, answer);
        };
      });
    Object.assign(globalThis, {
      answerNow: () => [...answerNow, ...late].forEach((go) => go()),
    });
  });
  await act();
  await app.electron.evaluate(() =>
    (globalThis as unknown as { answerNow: () => void }).answerNow(),
  );
  await app.settle();
}

test(
  'what somebody types while the stored values are on their way stays',
  {
    annotation: covers(
      ...KINDS.map(({ id }) => `screens/${id}-edit/typed-early`),
      'screens/interactions-edit/typed-early',
    ),
  },
  async ({ app }) => {
    const ids: Record<string, string> = {};
    for (const [id, maker] of Object.entries(makers)) {
      ids[id] = await maker(app, 'As stored');
    }
    // the interview of a participant is called like its template
    await make.experiment(app, 'With an interview', {
      interactionTemplates: [ids['interaction-templates']],
      participants: [ids['human-participants']],
    });
    await signIn(app);
    const interactions = { id: 'interactions', path: '/interactions' };
    for (const { id, path } of [...KINDS, interactions]) {
      await goTo(app, path);
      await withLateAnswers(app, async () => {
        await fromRowMenu(app, 'As stored', 'Edit');
        await expect(field(app, 'Name')).toHaveValue('As stored');
        await field(app, 'Name').fill('Typed early');
      });
      await expect(field(app, 'Name'), id).toHaveValue('Typed early');
    }
  },
);

const LISTS: Pick<Kind, 'id' | 'path' | 'table'>[] = [
  ...KINDS,
  { id: 'interactions', path: '/interactions', table: 'interaction' },
  { id: 'exchanges', path: '/exchanges', table: 'exchange' },
];

test(
  'a page whose data cannot be read says so',
  {
    annotation: covers(
      ...LISTS.map(({ id }) => `screens/${id}/unreadable`),
      'settings/page/unreadable',
    ),
  },
  async ({ app }) => {
    const problem = main(app).getByRole('alert');
    const settings = { path: '/settings', table: 'setting' };
    for (const { path, table } of [settings, ...LISTS]) {
      await app.database.change(`ALTER TABLE "${table}" RENAME TO elsewhere`);
      // somebody can sign in although their settings cannot be read
      if (path === settings.path) await signIn(app);
      await goTo(app, path);
      await expect(problem).toHaveText(
        `This page could not be loaded. Open it again.SQLITE_ERROR: no such table: ${table}`,
      );
      await app.database.change(`ALTER TABLE elsewhere RENAME TO "${table}"`);
      // it is loaded each time the page is opened
      await goTo(app, '/support');
      await goTo(app, path);
      await app.settle();
      await expect(problem).toHaveCount(0);
    }
  },
);

test(
  '"Back" leads to where somebody came from, and stores nothing',
  { annotation: covers('screens/back/pages', 'screens/back/settings') },
  async ({ app }) => {
    const ids: Record<string, string> = {};
    for (const [id, maker] of Object.entries(makers)) {
      ids[id] = await maker(app, 'As stored');
    }
    await make.experiment(app, 'With an interview', {
      interactionTemplates: [ids['interaction-templates']],
      participants: [ids['human-participants']],
    });
    await signIn(app);
    const before = await app.database.everything();
    /** Presses "Back", which has to lead to this page. */
    const back = async (path: string): Promise<void> => {
      await main(app)
        .getByRole('button', { name: 'Back', exact: true })
        .click();
      await expect(app.page).toHaveURL(new RegExp(`#${path}$`));
    };

    for (const kind of KINDS) {
      await openNewForm(app, kind);
      await field(app, 'Name').fill('Never saved');
      await back(kind.path);
    }
    const interactions = { id: 'interactions', path: '/interactions' };
    for (const { path } of [...KINDS, interactions]) {
      await goTo(app, path);
      await listRow(app, 'As stored')
        .getByRole('link', { name: 'View' })
        .click();
      await idFromAddress(app, path);
      await back(path);
      await fromRowMenu(app, 'As stored', 'Edit');
      await expect(field(app, 'Name')).toHaveValue('As stored');
      await field(app, 'Name').fill('Never saved');
      await back(path);
    }
    await goTo(app, '/settings');
    await main(app).getByRole('link', { name: 'Edit' }).click();
    await back('/settings');
    await goTo(app, '/settings/language-models');
    await back('/settings');
    expect(await app.database.everything()).toEqual(before);

    // nobody comes from anywhere before signing in
    await signOut(app);
    await app.page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(app.page).toHaveURL(/#\/login$/);
  },
);
