// Opens the game in an installed Chrome or Edge, with a real GPU, for screenshots
// and smoke tests. Uses its own throw-away server and profile.
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer, preview } from 'vite';

/** `built` serves the finished game from `dist` instead of the sources. */
async function serve(built) {
  const options = { port: 0, strictPort: false };
  if (built) return preview({ preview: options, logLevel: 'error' });
  const server = await createServer({
    server: { ...options, hmr: false },
    // Bundled dependencies live in a folder that servers running side by side fight over.
    optimizeDeps: { noDiscovery: true, include: [] },
    logLevel: 'error',
  });
  return server.listen();
}

/** Saves what is on screen, as .png, .jpg or .webp, which is the smallest. */
export async function photograph(page, path) {
  if (!path.endsWith('.webp')) return page.screenshot({ path });
  const png = await page.screenshot();
  const webp = await page.evaluate(async (png) => {
    const picture = await (await fetch(`data:image/png;base64,${png}`)).blob();
    const bitmap = await createImageBitmap(picture);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.82 });
    return new Promise((done) => {
      const reader = new FileReader();
      reader.onload = () => done(reader.result.split(',')[1]);
      reader.readAsDataURL(blob);
    });
  }, png.toString('base64'));
  writeFileSync(path, Buffer.from(webp, 'base64'));
}

export async function openGame({
  width = 1600,
  height = 1000,
  ratio = 1,
  touch = false,
  query = '',
  built = false,
} = {}) {
  const server = await serve(built);
  const { port } = server.httpServer.address();

  let browser;
  for (const channel of ['chrome', 'msedge']) {
    try {
      browser = await chromium.launch({
        channel,
        args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=default'],
        // Whoever plays has scrollbars, so pictures should have them too.
        ignoreDefaultArgs: ['--hide-scrollbars'],
      });
      break;
    } catch {
      // Try the next one.
    }
  }
  if (!browser) throw new Error('needs Chrome or Edge');

  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: ratio,
    hasTouch: touch,
  });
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
