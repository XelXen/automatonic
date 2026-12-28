// Opens the game in an installed Chrome or Edge, with a real GPU, for screenshots
// and smoke tests. Uses its own throw-away server and profile.
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

export async function openGame({ width = 1600, height = 1000, ratio = 1, query = '' } = {}) {
  const server = await createServer({
    server: { port: 0, strictPort: false, hmr: false },
    logLevel: 'error',
  });
  await server.listen();
  const { port } = server.httpServer.address();

  let browser;
  for (const channel of ['chrome', 'msedge']) {
    try {
      browser = await chromium.launch({
        channel,
        args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=default'],
      });
      break;
    } catch {
      // Try the next one.
    }
  }
  if (!browser) throw new Error('needs Chrome or Edge');

  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: ratio });
  const problems = [];
  let fail;
  const crash = new Promise((_, reject) => {
    fail = reject;
  });
  crash.catch(() => {});
  page.on('pageerror', (error) => {
    problems.push(String(error.stack ?? error));
    fail(new Error('the page crashed'));
  });
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') problems.push(message.text());
  });
  await page.goto(`http://localhost:${port}/${query}`);
  /** Wait for something inside the page, but not for a page that has crashed. */
  const until = (test, timeout = 20_000) =>
    Promise.race([page.waitForFunction(test, null, { timeout }), crash]);
  const close = async () => {
    await browser.close();
    await server.close();
  };
  return { page, problems, until, close };
}
