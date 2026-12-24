import { setTimeout as wait } from 'timers/promises';

import { enter, reply } from '../app/chat';
import { prepare } from '../app/prepare';
import { test } from '../app/test';
import { shortInterview } from '../experiments/plan';

test.use({ appOptions: { settings: { cleansUp: process.env.CLEANS === '1' } } });
for (const marking of [true, false])
  for (const size of [100, 1000, 3000, 6000, 12000])
    test(`trial marking ${marking} size ${size}`, async ({ app }) => {
      await enter(app, await prepare(app, shortInterview()));
      await reply(app, 'It was quiet.');
      await app.electron.evaluate(
        ({ app: own }, [arrays, marks]) => {
          own.on('quit', () => {
            const { appRequire } = (globalThis as any).__botticelliE2E;
            if (marks) appRequire('v8').setFlagsFromString('--stress-incremental-marking');
            (globalThis as any).kept = Array.from({ length: arrays as number }, (_, n) => new Array(1000).fill({ n }));
          });
        },
        [size, marking],
      );
      const from = Date.now();
      const quitting = app.close();
      const ended = await Promise.race([quitting.then(() => true), wait(25_000).then(() => false)]);
      console.log(`TRIAL ${process.env.CLEANS ?? ''} marking ${marking} size ${size}: ${ended ? 'ended' : 'HANGS'} after ${Date.now() - from} ms`);
      if (!ended) {
        process.kill(app.pid, 'SIGKILL');
        await quitting.catch(() => undefined);
      }
    });
