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

/**
 * `stage` is where the game runs. That is the page itself, except for a `guest`, who plays in
 * a frame of a page that allows next to nothing. `notch` lists what the phone keeps for
 * itself at the top, right, bottom and left.
 */
export async function openGame({
  width = 1600,
  height = 1000,
  ratio = 1,
  touch = false,
  query = '',
  built = false,
  guest = false,
  notch,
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
  if (notch) {
    const [top, right, bottom, left] = notch;
    const insets = { top, right, bottom, left };
    for (const [side, size] of Object.entries(insets)) insets[`${side}Max`] = size;
    const tools = await page.context().newCDPSession(page);
    await tools.send('Emulation.setSafeAreaInsetsOverride', { insets });
  }
  const address = `http://localhost:${port}/${query}`;
  let stage = page;
  if (guest) {
    await page.addInitScript(refuse);
    // Some web servers have never heard of WebAssembly.
    await page.route('**/*.wasm', async (route) => {
      const response = await route.fetch();
      const headers = { ...response.headers(), 'content-type': 'application/octet-stream' };
      await route.fulfill({ response, headers });
    });
    await page.setContent(
      `<iframe src="${address}" sandbox="allow-scripts allow-same-origin"
         style="position: fixed; inset: 0; width: 100%; height: 100%; border: 0"></iframe>`,
    );
    stage = await (await page.$('iframe')).contentFrame();
  } else await page.goto(address);
  /** Wait for something inside the page, but not for a page that has crashed. */
  const until = (test, timeout = 20_000) =>
    Promise.race([stage.waitForFunction(test, null, { timeout }), crash]);
  const close = async () => {
    await browser.close();
    await server.close();
  };
  return { page, stage, problems, until, close };
}

/** Runs in the page: whoever wants to store something is turned away. */
function refuse() {
  for (const name of ['localStorage', 'sessionStorage', 'indexedDB']) {
    Object.defineProperty(window, name, {
      get() {
        throw new DOMException('Not here', 'SecurityError');
      },
    });
  }
}
