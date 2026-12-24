// Temporary: starts the app without Playwright's debugger and lets it quit by itself.
import { expect, test } from '@playwright/test';
import { execFileSync } from 'child_process';
import { once } from 'events';
import fs from 'fs';

import { App } from '../app/app';

for (let n = 0; n < 300; n += 1) {
  test(`quits alone ${n}`, async () => {
    // eslint-disable-next-line
    const app = await (App as any).prepare({
      env: { QUIT_AFTER: String(1200 + (n % 20) * 40) },
    });
    const child = app.startOnItsOwn();
    let said = '';
    child.stdout.on('data', (data: Buffer) => (said += data));
    child.stderr.on('data', (data: Buffer) => (said += data));
    const ended = once(child, 'close');
    const hung = await Promise.race([
      ended.then(() => false),
      new Promise((resolve) => setTimeout(() => resolve(true), 25_000)),
    ]);
    fs.appendFileSync('quit/quits', `${child.pid} ${hung} ${/E2E quits/.test(said)}\n`);
    if (hung) {
      execFileSync('bash', ['e2e/diagnose.sh', String(child.pid)]);
      child.kill('SIGKILL');
      await ended;
      fs.writeFileSync(`quit/hung-${child.pid}/said.txt`, said);
    }
    await app.dispose();
    expect(hung).toBe(false);
    expect(said).toContain('E2E quits');
  });
}
