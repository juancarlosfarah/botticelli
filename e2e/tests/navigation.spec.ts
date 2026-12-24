// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { Locator } from '@playwright/test';

import type { App } from '../app/app';
import { make } from '../app/make';
import { KINDS, listRow, main } from '../app/pages';
import {
  RESEARCHER,
  closeSidebar,
  goTo,
  openSidebar,
  signIn,
  signOut,
} from '../app/screens';
import { expect, test } from '../app/test';
import { covers } from '../matrix/matrix';

const address = ({ page }: App): string => new URL(page.url()).hash.slice(1);

test(
  'signing in needs an e-mail address, and leads to the set-up only once',
  {
    annotation: covers(
      'screens/login/normal',
      'screens/login/not-an-address',
      'screens/login/first-time',
      'screens/login/restart',
      'screens/home/normal',
      'screens/home/no-key',
    ),
  },
  async ({ app }) => {
    const { page } = app;
    const login = page.getByRole('button', { name: 'Login' });
    for (const [typed, message] of [
      ['', 'Please enter your email address'],
      ['   ', 'Please enter your email address'],
      ['researcher', 'Enter a valid email address'],
      ['researcher@example', 'Enter a valid email address'],
      ['re searcher@example.org', 'Enter a valid email address'],
      ['@example.org', 'Enter a valid email address'],
    ]) {
      await page.getByPlaceholder('Email').fill(typed);
      await login.click();
      await expect(page.getByText(message)).toBeVisible();
      expect(address(app)).toBe('/login');
    }
    // nothing of the app is within reach before signing in
    await goTo(app, '/experiments');
    await expect(page.getByPlaceholder('Email')).toBeVisible();
    await expect(page.getByRole('menuitem')).toHaveCount(0);

    await page.getByPlaceholder('Email').fill(RESEARCHER);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/setup$/);
    await expect(main(app).getByRole('heading', { level: 2 })).toHaveText(
      'Set up Botticelli',
    );

    await goTo(app, '/home');
    await expect(main(app).getByRole('heading', { level: 1 })).toHaveText(
      'Welcome to Botticelli',
    );
    await expect(main(app).getByRole('alert')).toContainText(
      'No API key is saved yet.',
    );
    expect(address(app)).toBe('/home');

    // a restart asks who it is, and then goes straight to the home page
    await app.close();
    await app.open();
    await expect(app.page.getByPlaceholder('Email')).toBeVisible();
    await signIn(app);
    await expect(app.page).toHaveURL(/#\/home$/);
  },
);

test(
  'signing out hides everything until somebody signs in again',
  { annotation: covers('screens/login/sign-out') },
  async ({ app }) => {
    const { page } = app;
    await make.experiment(app, 'Mine');
    await make.experiment(app, 'Theirs', { email: 'other@example.org' });
    await signIn(app);
    await goTo(app, '/experiments');
    await expect(listRow(app, 'Mine')).toBeVisible();
    await signOut(app);
    await expect(page.getByText('Mine')).toBeHidden();
    await signIn(app, 'other@example.org');
    await goTo(app, '/experiments');
    await expect(listRow(app, 'Theirs')).toBeVisible();
    await expect(listRow(app, 'Mine')).toBeHidden();
  },
);

/** The entry with this name, in the group of the sidebar that has it. */
/** A part of the sidebar: all of it, or what is in a group within groups. */
const sidebar = ({ page }: App, ...groups: string[]): Locator =>
  groups.reduce(
    (within, name) =>
      within
        .getByRole('listitem')
        .filter({ has: page.getByRole('button', { name, exact: true }) }),
    page.locator('.Sidebar'),
  );

const entry = (app: App, name: string, ...groups: string[]): Locator =>
  sidebar(app, ...groups).getByRole('menuitem', { name, exact: true });

test(
  'the sidebar leads to every list',
  {
    annotation: covers(
      'screens/sidebar/normal',
      'screens/sidebar/groups',
      'screens/support/normal',
    ),
  },
  async ({ app }) => {
    await signIn(app);
    await openSidebar(app);
    // the groups are closed at first, and open and close with a click
    for (const groups of [
      ['Interactions'],
      ['Exchanges'],
      ['Agents'],
      ['Agents', 'Artificial'],
      ['Agents', 'Human'],
    ]) {
      const group = sidebar(app, ...groups);
      const isOpen = async (): Promise<boolean> => {
        const content = group.locator('xpath=./div[last()]');
        return ((await content.boundingBox())?.height ?? 0) > 20;
      };
      const button = group.getByRole('button').first();
      await expect.poll(isOpen, `${groups} at first`).toBe(false);
      await button.click();
      await expect.poll(isOpen, `${groups} opened`).toBe(true);
      await button.click();
      await expect.poll(isOpen, `${groups} closed`).toBe(false);
      await button.click();
      await expect.poll(isOpen, `${groups} opened again`).toBe(true);
    }

    for (const [path, name, ...groups] of [
      ['/experiments', 'Experiments'],
      ['/simulations', 'Simulations'],
      ['/interactions/templates', 'Templates', 'Interactions'],
      ['/exchanges/templates', 'Templates', 'Exchanges'],
      ['/triggers', 'Triggers'],
      ['/agents/artificial/assistants', 'Assistants', 'Agents', 'Artificial'],
      ['/agents/artificial/evaluators', 'Evaluators', 'Agents', 'Artificial'],
      [
        '/agents/artificial/participants',
        'Participants',
        'Agents',
        'Artificial',
      ],
      ['/agents/human/assistants', 'Assistants', 'Agents', 'Human'],
      ['/agents/human/participants', 'Participants', 'Agents', 'Human'],
      ['/settings', 'Settings'],
      ['/support', 'Support'],
      ['/home', 'Home'],
    ]) {
      await entry(app, name, ...groups).click();
      await expect.poll(() => address(app)).toBe(path);
      const kind = KINDS.find((candidate) => candidate.path === path);
      if (kind) {
        await expect(
          main(app).getByRole('link', { name: kind.link, exact: true }),
        ).toBeVisible();
      }
    }
    await entry(app, 'Support').click();
    await expect(main(app)).toHaveText(/support/i);
  },
);

test(
  'the ways home, and addresses that do not exist',
  {
    annotation: covers(
      'screens/home/breadcrumbs',
      'screens/setup/done',
      'screens/start/normal',
      'screens/unknown-address/normal',
    ),
  },
  async ({ app }) => {
    const { page } = app;
    const expectHome = (): Promise<void> =>
      expect(main(app).getByRole('heading', { level: 1 })).toHaveText(
        'Welcome to Botticelli',
      );
    const participant = await make.participant(app, 'Robin');
    await signIn(app);
    await expect(page).toHaveURL(/#\/setup$/);
    await main(app).getByRole('button', { name: 'Done' }).click();
    await expectHome();
    await expect(page).toHaveURL(/#\/home$/);

    await goTo(app, `/agents/human/participants/${participant}`);
    await main(app).getByRole('link', { name: 'Home' }).click();
    await expectHome();

    await goTo(app, '/nowhere');
    await expect(main(app).getByRole('heading', { level: 2 })).toHaveText(
      'Page Not Found',
    );
    await main(app).getByRole('link', { name: 'Go to the home page' }).click();
    await expectHome();
  },
);

test(
  'a narrow window: the sidebar comes when it is called',
  {
    annotation: covers(
      'screens/sidebar/narrow-window',
      'screens/sidebar/keyboard',
    ),
  },
  async ({ app }) => {
    const { page } = app;
    await signIn(app);
    await app.electron.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setContentSize(600, 600),
    );
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(600);
    const inView = async (): Promise<boolean> => {
      const box = await entry(app, 'Experiments').boundingBox();
      return Boolean(box && box.x + box.width > 0);
    };
    await expect.poll(inView).toBe(false);
    await openSidebar(app);
    await expect.poll(inView).toBe(true);
    await entry(app, 'Experiments').click();
    await expect(page).toHaveURL(/#\/experiments$/);
    await closeSidebar(app);
    await expect.poll(inView).toBe(false);
    await signOut(app);
    await signIn(app);
    await expect.poll(inView).toBe(false);

    // with the keyboard, the same button also sends it away
    const menu = page
      .getByRole('button')
      .filter({ has: page.getByTestId('MenuIcon') });
    await menu.press('Enter');
    await expect.poll(inView).toBe(true);
    await menu.press('Enter');
    await expect.poll(inView).toBe(false);
  },
);

test(
  'light and dark, remembered',
  { annotation: covers('settings/color-scheme/normal') },
  async ({ app }) => {
    await signIn(app);
    const scheme = (): Promise<string | null> =>
      app.page.locator('html').getAttribute('data-joy-color-scheme');
    expect(await scheme()).toBe('light');
    await openSidebar(app);
    await app.page.locator('#toggle-mode').click();
    await expect.poll(scheme).toBe('dark');
    await app.close();
    await app.open();
    await signIn(app);
    await expect.poll(scheme).toBe('dark');
    await openSidebar(app);
    await app.page.locator('#toggle-mode').click();
    await expect.poll(scheme).toBe('light');
  },
);

test(
  'selecting entries of a list, and sorting them',
  {
    annotation: covers(
      'screens/selection/normal',
      'screens/selection/empty',
      'screens/exchange-templates/sorting',
    ),
  },
  async ({ app }) => {
    await signIn(app);
    const boxes = main(app).getByRole('checkbox');
    for (const { path, link } of KINDS) {
      await goTo(app, path);
      await expect(main(app).getByRole('link', { name: link })).toBeVisible();
      await expect(boxes.first()).not.toBeChecked();
    }
    for (const name of ['Banana', 'apple', 'Cherry']) {
      await make.exchangeTemplate(app, name);
    }
    await goTo(app, '/home');
    await goTo(app, '/exchanges/templates');
    const names = (): Promise<string[]> =>
      main(app).locator('tbody > tr > td:nth-child(2)').allInnerTexts();
    const up = ['apple', 'Banana', 'Cherry'];
    await expect.poll(names).toEqual(up);
    await main(app).locator('thead').getByText('Name').click();
    await expect.poll(names).toEqual([...up].reverse());
    await main(app).locator('thead').getByText('Name').click();
    await expect.poll(names).toEqual(up);

    const [all, first, second, third] = [0, 1, 2, 3].map((n) => boxes.nth(n));
    await expect(boxes).toHaveCount(4);
    await first.check();
    await expect(all).not.toBeChecked();
    await expect(all).toHaveAttribute('aria-checked', 'mixed');
    await all.click();
    for (const box of [first, second, third]) await expect(box).toBeChecked();
    await second.uncheck();
    await expect(all).not.toBeChecked();
    await second.check();
    await expect(all).toBeChecked();
    await all.uncheck();
    for (const box of [first, second, third]) {
      await expect(box).not.toBeChecked();
    }
  },
);
