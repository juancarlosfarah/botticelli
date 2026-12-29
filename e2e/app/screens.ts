// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { type Locator, expect } from '@playwright/test';

import type { App } from './app';

/**
 * What a researcher does with the app, one function per task, with the names
 * that are on the screen.
 */
export const RESEARCHER = 'researcher@example.org';
/** Not a key of any provider. */
export const API_KEY = 'sk-simulated-0123456789abcdef';

/**
 * Opens a page of the app by its address, such as `/experiments`, and waits
 * for its data: until then it shows what the interface knows from before.
 */
export async function goTo(app: App, route: string): Promise<void> {
  await app.page.evaluate((hash) => {
    window.location.hash = hash;
  }, `#${route}`);
  await app.settle();
}

/** Whether the sidebar was called. A wide window shows it without a call. */
const sidebarIsOpen = ({ page }: App): Promise<boolean> =>
  page.evaluate(() =>
    Boolean(
      getComputedStyle(document.documentElement).getPropertyValue(
        '--SideNavigation-slideIn',
      ),
    ),
  );

/**
 * Brings the sidebar in where it is not in view: in a narrow window, and on
 * Windows from the start, as the frame there counts as part of the window.
 */
export async function openSidebar(app: App): Promise<void> {
  const menu = app.page
    .getByRole('button')
    .filter({ has: app.page.getByTestId('MenuIcon') });
  if (!(await menu.isVisible()) || (await sidebarIsOpen(app))) return;
  await menu.click();
}

/** Sends it away again, with a click next to it. */
export async function closeSidebar(app: App): Promise<void> {
  if (!(await sidebarIsOpen(app))) return;
  await app.page
    .locator('.Sidebar-overlay')
    .click({ position: { x: 5, y: 5 } });
}

/** The field of the login page, which is in the language used last. */
const emailField = ({ page }: App): Locator =>
  page.getByPlaceholder(/^E-?mail$/);

/** Signs in and, the first time, leaves the set-up page. */
export async function signIn(app: App, email = RESEARCHER): Promise<void> {
  const { page } = app;
  await emailField(app).fill(email);
  await page.getByRole('button', { name: /^(Login|Connexion)$/ }).click();
  await expect(emailField(app)).toBeHidden();
  // it is still there if somebody signed out with it
  await closeSidebar(app);
}

/** Signs out with the button at the end of the sidebar. */
export async function signOut(app: App): Promise<void> {
  await openSidebar(app);
  await app.page.locator('.Sidebar').getByRole('button').last().click();
  await expect(emailField(app)).toBeVisible();
}

/** Saves a provider's API key on the page that the first run offers. */
export async function saveApiKey(
  app: App,
  provider: string,
  apiKey = API_KEY,
): Promise<void> {
  const { page } = app;
  await goTo(app, `/settings/language-models/setup?provider=${provider}`);
  await page.getByLabel('API key').fill(apiKey);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('button', { name: 'Remove key' })).toBeVisible();
}

/** Creates a participant and returns to where the app shows it. */
export async function createParticipant(
  app: App,
  name: string,
  prompt = '',
): Promise<void> {
  const { page } = app;
  // the sidebar around the page has text fields of its own
  const main = page.getByRole('main');
  await goTo(app, '/agents/human/participants/new');
  await main.getByLabel('Name', { exact: true }).fill(name);
  if (prompt) await main.getByLabel('Participant prompt').fill(prompt);
  await main.getByRole('button', { name: 'Save' }).click();
  await expect(main.getByText(name, { exact: true })).toBeVisible();
}

/** Creates the case study's Experiment, and stays on its page. */
export async function loadCaseStudy(app: App): Promise<void> {
  const { page } = app;
  await goTo(app, '/experiments');
  await page.getByRole('button', { name: 'Load case-study example' }).click();
  await expect(page.getByText('Experiment imported.')).toBeVisible();
}

/** Creates an Experiment from a file, and stays on its page. */
export async function importExperiment(app: App, file: string): Promise<void> {
  const { page } = app;
  await goTo(app, '/experiments');
  await app.answerDialog(file);
  await page.getByRole('button', { name: 'Import…' }).click();
  await expect(page.getByText('Experiment imported.')).toBeVisible();
}

/** Adds participants to the Experiment whose page is open. */
export async function addParticipants(
  { page }: App,
  names: string[],
): Promise<void> {
  await page.getByRole('combobox', { name: 'Participants to add' }).click();
  for (const name of names) await page.getByRole('option', { name }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  for (const name of names) {
    await expect(participantRow({ page } as App, name)).toBeVisible();
  }
}

/** The participant's row in the table of the Experiment's page. */
export const participantRow = ({ page }: App, name: string): Locator =>
  page
    .locator('tbody > tr')
    .filter({ has: page.locator('td').getByText(name, { exact: true }) })
    .first();

/** The link that opens a participant's Interaction, from its own column. */
export async function interactionLink(
  app: App,
  participant: string,
  interaction: string,
  name: 'Start' | 'Resume' | 'View',
): Promise<Locator> {
  const headers = app.page.locator('thead th');
  await expect(
    headers.filter({ hasText: interaction }),
    `the column of "${interaction}"`,
  ).not.toHaveCount(0);
  const column = (await headers.allInnerTexts()).findIndex(
    (header) => header.trim() === interaction,
  );
  return participantRow(app, participant)
    .locator(':scope > td')
    .nth(column)
    .getByRole('link', { name });
}

/** Exports the Experiment whose page is open, with its conversations. */
export async function exportExperiment(
  app: App,
  file: string,
  { keystrokes = true, pseudonymize = false } = {},
): Promise<void> {
  const { page } = app;
  await page.getByRole('button', { name: 'Export…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel("Include participants' conversations").check();
  await dialog.getByLabel('Include keystroke timings').setChecked(keystrokes);
  await dialog
    .getByLabel('Replace participant names with codes')
    .setChecked(pseudonymize);
  await app.answerDialog(file);
  await dialog.getByRole('button', { name: 'Export…' }).click();
  await expect(dialog.getByText('Saved')).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
}
