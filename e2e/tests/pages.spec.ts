// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { Locator } from '@playwright/test';

import type { App } from '../app/app';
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
import { goTo, signIn } from '../app/screens';
import { expect, test } from '../app/test';
import { covers, knownBug } from '../matrix/matrix';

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

/** Kinds with the bug `error-when-not-found`. */
const THROWN_BY = [
  'experiments',
  'simulations',
  'interaction-templates',
  'exchange-templates',
];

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
      await signIn(app);

      const make = async (values: Record<string, string>): Promise<string> => {
        await openNewForm(app, kind);
        const wanted = kind.headings.new;
        if (kind.id === 'artificial-participants') {
          await knownBug('misspelled-heading', () =>
            expect(heading(app)).toHaveText(wanted, { timeout: 1_000 }),
          );
        } else {
          await expect(heading(app)).toHaveText(wanted);
        }
        for (const { label, column } of kind.fields) {
          await field(app, label).fill(values[column]);
        }
        await save(app);
        const id = await idFromAddress(app, kind.path);
        if (kind.id === 'exchange-templates') {
          const errors = await app.takeErrors();
          await knownBug('same-channel-twice', () =>
            expect(errors).toEqual([]),
          );
        }
        return id;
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
          if (
            kind.id === 'artificial-participants' &&
            label === 'Description'
          ) {
            await knownBug('label-without-field', () =>
              expect(field(app, label)).toBeVisible({ timeout: 1_000 }),
            );
            // the second of the form's three fields that can be changed
            const input = main(app).getByRole('textbox').nth(2);
            await expect(input).toHaveValue(first[column]);
            await input.fill(changed[column]);
            continue;
          }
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
      const expectNotFound = (): Promise<void> =>
        expect(main(app)).toHaveText(kind.notFound, { timeout: 2_000 });

      await goTo(app, `${kind.path}/${nothing}`);
      if (kind.id === 'interaction-templates') {
        await knownBug('not-found-keeps-loading', expectNotFound);
      } else {
        await expectNotFound();
      }
      const errors = await app.takeErrors();
      if (THROWN_BY.includes(kind.id)) {
        await knownBug('error-when-not-found', () =>
          expect(errors).toEqual([]),
        );
      } else {
        expect(errors).toEqual([]);
      }

      // a page with another text in between
      await goTo(app, '/support');
      await expect(main(app)).toHaveText(/support/);
      await goTo(app, `${kind.path}/${nothing}/edit`);
      if (kind.id === 'exchange-templates') await expectNotFound();
      else await knownBug('empty-form-for-nothing', expectNotFound);
      // the same error again, from the same request
      if (THROWN_BY.includes(kind.id)) await app.takeErrors();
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
    const makers = {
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
