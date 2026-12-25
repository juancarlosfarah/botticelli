// Temporary: which way of hiding a window makes the page draw only one frame
// per second?
import { App } from '../app/app';
import { signIn } from '../app/screens';
import { test } from '@playwright/test';

type Hiding = { opacity?: number; mouse?: boolean };
const VARIANTS: Record<string, Hiding> = {
  'as it is': {},
  'opacity 1': { opacity: 1 },
  'opacity 0.01': { opacity: 0.01 },
  'opacity 0.001': { opacity: 0.001 },
  'opacity 0.004': { opacity: 0.004 },
  'mouse as usual': { mouse: true },
};

const measure = (app: App): Promise<string> =>
  app.page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const times: number[] = [];
        const from = performance.now();
        const frame = (now: number): void => {
          times.push(now);
          if (performance.now() - from > 4_000)
            resolve(`${((times.length - 1) / 4).toFixed(1)} frames/s`);
          else requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      }),
  );

for (const [name, hiding] of Object.entries(VARIANTS))
  test(`rate ${name}`, async () => {
    const app = await App.start({});
    await app.electron.evaluate(({ BrowserWindow }, { opacity, mouse }) => {
      const [window] = BrowserWindow.getAllWindows();
      if (opacity !== undefined) window.setOpacity(opacity);
      if (mouse) window.setIgnoreMouseEvents(false);
    }, hiding);
    const say = async (when: string): Promise<void> =>
      console.log(`RATE ${name} ${when}: ${await measure(app)}`);
    await say('at the start');
    await signIn(app);
    await say('signed in');
    await say('a little later');
    const opacity = await app.electron.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].getOpacity(),
    );
    console.log(`RATE ${name}: opacity is ${opacity}`);
    await app.dispose();
  });
