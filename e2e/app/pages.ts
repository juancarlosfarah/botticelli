// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { type Locator, expect } from '@playwright/test';

import type { App } from './app';
import { goTo } from './screens';

/** The part of the window next to the sidebar. */
export const main = ({ page }: App): Locator => page.getByRole('main');

/** A field of a form, by the label that is on the screen. */
export const field = (app: App, label: string): Locator =>
  main(app).getByLabel(label, { exact: true });

/** Picks options of a list by their names, as many as it may have. */
export async function choose(
  app: App,
  label: string,
  ...options: string[]
): Promise<void> {
  const { page } = app;
  await main(app).getByRole('combobox', { name: label, exact: true }).click();
  for (const name of options) {
    const option = page.getByRole('option', { name, exact: true });
    await expect(option, `the option "${name}" of "${label}"`).toBeVisible();
    await option.click();
  }
  // a list of one closes by itself, a list of several stays open
  if (await page.getByRole('listbox').isVisible()) {
    await page.keyboard.press('Escape');
  }
}

/** What a page shows below a label. */
export const shown = (app: App, label: string): Locator =>
  main(app)
    .locator('p')
    .filter({ hasText: new RegExp(`^${label.replace(/[()?]/g, '\\$&')}$`) })
    .first()
    .locator('xpath=following-sibling::*[1]');

/** The row of a list, by the name in it. */
export const listRow = (app: App, name: string): Locator =>
  main(app)
    .locator('tbody > tr')
    .filter({ has: app.page.getByText(name, { exact: true }) });

/** Chooses from the menu at the end of a list's row. */
async function fromMenuOf(app: App, row: Locator, item: string): Promise<void> {
  await row.getByRole('button').last().click();
  await app.page.getByRole('menuitem', { name: item, exact: true }).click();
}

/**
 * Chooses "Delete", or what it is called in the language on the screen, and
 * returns the question that the app asks before it deletes anything.
 */
export async function askToDelete(
  app: App,
  row: Locator,
  item = 'Delete',
): Promise<Locator> {
  await fromMenuOf(app, row, item);
  const question = app.page.getByRole('alertdialog');
  await expect(question).toBeVisible();
  return question;
}

/** Deletes what a list's row is about, and confirms that it can go. */
export async function deleteRow(app: App, row: Locator): Promise<void> {
  const question = await askToDelete(app, row);
  await question.getByRole('button', { name: 'Delete', exact: true }).click();
}

/** Does the same, or opens the form, for the row with this name. */
export async function fromRowMenu(
  app: App,
  name: string,
  item: 'Edit' | 'Delete',
): Promise<void> {
  const row = listRow(app, name);
  if (item === 'Delete') await deleteRow(app, row);
  else await fromMenuOf(app, row, item);
}

/** The id at the end of the page's address, once it is that of `path`. */
export async function idFromAddress(app: App, path: string): Promise<string> {
  const { page } = app;
  const address = new RegExp(`#${path}/([0-9a-f-]{36})$`);
  await expect(page).toHaveURL(address);
  return (address.exec(page.url()) as RegExpExecArray)[1];
}

/** Lists cut long texts and end them with three dots. */
export const cut = (text: string, length = 30): string => {
  const characters = [...text];
  return characters.length <= length
    ? text
    : `${characters.slice(0, length - 3).join('')}...`;
};

/** A text of a form, and where it ends up. */
export type TextField = {
  /** Its label in the form. */
  label: string;
  column: string;
  /** Its label on the page, if it is another one there. */
  shown?: string;
  /** Can be set in the form of a new one only. */
  onlyNew?: true;
  /** One line, or as many as you like. */
  line?: true;
};

/** Something with a list, a form to make one, a page, and a form to change it. */
export type Kind = {
  /** As in the matrix. */
  id: string;
  path: string;
  table: string;
  /** What the link above the list says. */
  link: string;
  headings: { new: string; page: string; edit: string };
  notFound: string;
  fields: TextField[];
  /** Characters that lists show of a name. */
  cutAt?: number;
};

const NAME: TextField = { label: 'Name', column: 'name', line: true };
const DESCRIPTION: TextField = { label: 'Description', column: 'description' };
const PARTICIPANT_PROMPT: TextField = {
  label: 'Participant prompt',
  column: 'modelInstructions',
};

export const KINDS: Kind[] = [
  {
    id: 'experiments',
    path: '/experiments',
    table: 'experiment',
    link: 'New Experiment',
    headings: {
      new: 'New Experiment',
      page: 'Experiment',
      edit: 'Edit Experiment',
    },
    notFound: 'Experiment Not Found',
    fields: [
      NAME,
      DESCRIPTION,
      { label: 'Experiment prompt', column: 'modelInstructions' },
    ],
  },
  {
    id: 'simulations',
    path: '/simulations',
    table: 'simulation',
    link: 'New Simulation',
    headings: {
      new: 'New Simulation',
      page: 'Simulation',
      edit: 'Edit Simulation',
    },
    notFound: 'Simulation Not Found',
    fields: [NAME, DESCRIPTION],
  },
  {
    id: 'interaction-templates',
    path: '/interactions/templates',
    table: 'interaction_template',
    link: 'New Interaction Template',
    headings: {
      new: 'New Interaction',
      page: 'Interaction',
      edit: 'Edit Interaction Template',
    },
    notFound: 'Interaction Template Not Found',
    fields: [
      NAME,
      DESCRIPTION,
      {
        label: 'Interaction prompt',
        column: 'modelInstructions',
        onlyNew: true,
      },
      {
        label: 'Participant Instructions',
        column: 'participantInstructions',
        onlyNew: true,
      },
      {
        label: 'Participant Instructions On Complete',
        column: 'participantInstructionsOnComplete',
        onlyNew: true,
      },
    ],
  },
  {
    id: 'exchange-templates',
    path: '/exchanges/templates',
    table: 'exchange_template',
    link: 'New Exchange Template',
    headings: {
      new: 'New Exchange',
      page: 'Exchange Template',
      edit: 'Edit Exchange Template',
    },
    notFound: 'Exchange Template Not Found',
    fields: [
      NAME,
      DESCRIPTION,
      { label: 'Exchange prompt', column: 'instructions' },
      { label: 'Cue', column: 'cue' },
      {
        label: 'Instructions On Complete',
        column: 'participantInstructionsOnComplete',
      },
    ],
  },
  {
    id: 'triggers',
    path: '/triggers',
    table: 'trigger',
    link: 'New Trigger',
    headings: { new: 'New Trigger', page: 'Trigger', edit: 'Edit Trigger' },
    notFound: 'Trigger Not Found',
    fields: [
      NAME,
      DESCRIPTION,
      {
        label: 'Instructions',
        column: 'criteria',
        shown: 'Criteria',
        onlyNew: true,
      },
    ],
    cutAt: 25,
  },
  {
    id: 'artificial-assistants',
    path: '/agents/artificial/assistants',
    table: 'agent',
    link: 'New Artificial Assistant',
    headings: {
      new: 'New Artificial Assistant',
      page: 'Agent',
      edit: 'Edit Artificial Assistant',
    },
    notFound: 'Agent Not Found',
    fields: [NAME, { label: 'Interviewer prompt', column: 'description' }],
    cutAt: 25,
  },
  {
    id: 'artificial-evaluators',
    path: '/agents/artificial/evaluators',
    table: 'agent',
    link: 'New Artificial Evaluator',
    headings: {
      new: 'New Artificial Evaluator',
      page: 'Agent',
      edit: 'Edit Artificial Evaluator',
    },
    notFound: 'Agent Not Found',
    fields: [NAME, DESCRIPTION],
    cutAt: 25,
  },
  {
    id: 'artificial-participants',
    path: '/agents/artificial/participants',
    table: 'agent',
    link: 'New Artificial Participant',
    headings: {
      new: 'New Artificial Participant',
      page: 'Agent',
      edit: 'Edit Artificial Participant',
    },
    notFound: 'Agent Not Found',
    fields: [NAME, DESCRIPTION, PARTICIPANT_PROMPT],
    cutAt: 25,
  },
  {
    id: 'human-assistants',
    path: '/agents/human/assistants',
    table: 'agent',
    link: 'New Human Assistant',
    headings: {
      new: 'New Human Assistant',
      page: 'Agent',
      edit: 'Edit Human Assistant',
    },
    notFound: 'Agent Not Found',
    fields: [NAME, DESCRIPTION],
    cutAt: 25,
  },
  {
    id: 'human-participants',
    path: '/agents/human/participants',
    table: 'agent',
    link: 'New Human Participant',
    headings: {
      new: 'New Human Participant',
      page: 'Agent',
      edit: 'Edit Human Participant',
    },
    notFound: 'Agent Not Found',
    fields: [NAME, DESCRIPTION, PARTICIPANT_PROMPT],
    cutAt: 25,
  },
];

/** Opens the list and leaves it by the link to the form of a new one. */
export async function openNewForm(app: App, kind: Kind): Promise<void> {
  await goTo(app, kind.path);
  await main(app).getByRole('link', { name: kind.link, exact: true }).click();
  await expect(app.page).toHaveURL(new RegExp(`#${kind.path}/new$`));
}

/** Presses the button that saves a form. */
export const save = (app: App): Promise<void> =>
  main(app).getByRole('button', { name: 'Save', exact: true }).click();
