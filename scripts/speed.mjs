// How fast is it on this machine? Prints what a frame costs in several situations, and
// how many simulated seconds fit into a real one (about 40 seconds):
//
//   npm run speed -- size=2560x1600
//
// A frame has to stay below 16 ms for a smooth picture at 60 Hz. With `passes=1` it asks
// the graphics card where the time goes instead.
import { openGame } from './browser.mjs';

const options = Object.fromEntries(process.argv.slice(2).map((pair) => pair.split('=')));
const [width, height] = (options.size ?? '1920x1200').split('x').map(Number);
const { page, problems, until, close } = await openGame({ width, height });

/** Begin a dish of the cookbook and let it settle for some simulated minutes. */
const settle = async (name, minutes) => {
  await page.evaluate(
    async ([name, minutes]) => {
      const { COOKBOOK } = await import('/src/game/cookbook.ts');
      const state = await import('/src/game/state.ts');
      const game = window.automatonic;
      window.previous = game.snapshot;
      game.create(
        COOKBOOK.find((dish) => dish.name === name),
        name,
      );
      state.tour.value = false;
      game.sim.send({ type: 'skip', ticks: minutes * 60 * 30 });
    },
    [name, minutes],
  );
  await page.waitForFunction(
    (time) => {
      const { snapshot } = window.automatonic;
      return snapshot !== window.previous && snapshot.header[1] > time;
    },
    minutes * 60 - 30,
    { timeout: 90_000 },
  );
  await page.waitForTimeout(1500);
};

/** Milliseconds for one frame, from the first call to the last finished pixel. */
const frameCost = (zoom, style) =>
  page.evaluate(
    async ([zoom, style]) => {
      const state = await import('/src/game/state.ts');
      const game = window.automatonic;
      const { gl } = game.painter;
      state.style.value = style;
      const at = game.whereIs(0);
      game.camera.aim(zoom > 1 ? at.x : 0, zoom > 1 ? at.y : 0, game.camera.fitScale * zoom);
      game.camera.jump();
      const pixel = new Uint8Array(4);
      const costs = [];
      for (let i = 0; i < 40; i++) {
        const start = performance.now();
        game.picture(1 / 60);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        costs.push(performance.now() - start);
      }
      return costs.sort((a, b) => a - b)[20];
    },
    [zoom, style],
  );

/** Milliseconds that the graphics card spends on each shader program per frame. */
const passCosts = (zoom, style) =>
  page.evaluate(
    async ([zoom, style]) => {
      const state = await import('/src/game/state.ts');
      const game = window.automatonic;
      const { gl, programs } = game.painter;
      const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      if (!timer) return null;
      state.style.value = style;
      const at = game.whereIs(0);
      game.camera.aim(zoom > 1 ? at.x : 0, zoom > 1 ? at.y : 0, game.camera.fitScale * zoom);
      game.camera.jump();
      let current = '';
      const queries = [];
      const undo = [];
      for (const [name, program] of Object.entries(programs)) {
        const { use } = program;
        program.use = () => {
          current = name;
          return use.call(program);
        };
        undo.push(() => {
          delete program.use;
        });
      }
      for (const call of ['drawArrays', 'drawArraysInstanced']) {
        const draw = gl[call];
        gl[call] = (...args) => {
          const query = gl.createQuery();
          gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
          draw.apply(gl, args);
          gl.endQuery(timer.TIME_ELAPSED_EXT);
          queries.push([current, query]);
        };
        undo.push(() => {
          delete gl[call];
        });
      }
      const FRAMES = 20;
      for (let i = 0; i < FRAMES; i++) {
        game.picture(1 / 60);
        await new Promise(requestAnimationFrame);
      }
      for (const back of undo) back();
      await new Promise((resolve) => setTimeout(resolve, 300));
      const total = {};
      for (const [name, query] of queries) {
        const ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
        total[name] = (total[name] ?? 0) + ms / FRAMES;
      }
      return total;
    },
    [zoom, style],
  );

/** Milliseconds of worker time per tick, and what that means for fast forward. */
const simulation = () =>
  page.evaluate(async () => {
    const state = await import('/src/game/state.ts');
    const game = window.automatonic;
    let [ticks, spent] = [0, 0];
    const stop = game.onFrame((_, frame) => {
      ticks += frame.ticks;
      spent += frame.spent;
    });
    game.setSpeed(Number.POSITIVE_INFINITY);
    await new Promise((resolve) => setTimeout(resolve, 2500));
    stop();
    const { measured, population } = state;
    const result = { perTick: spent / ticks, speed: measured.value, count: population.value };
    game.setSpeed(1);
    return result;
  });

/** Frames per second as the browser really shows them, for a second and a half. */
const framesShown = () =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const times = [];
        const next = (now) => {
          times.push(now);
          if (now - times[0] < 1500) requestAnimationFrame(next);
          else resolve(((times.length - 1) / (now - times[0])) * 1000);
        };
        requestAnimationFrame(next);
      }),
  );

async function everything() {
  const head = ['world', 'creatures', 'all', 'closer', 'close', 'pixels', 'shown', 'tick', 'speed'];
  const row = (cells) =>
    console.log(cells.map((c, i) => String(c)[i ? 'padStart' : 'padEnd'](i ? 10 : 14)).join(''));
  row(head);
  for (const [name, minutes] of [
    ['First Drop', 6],
    ['The Meadow', 8],
  ]) {
    await settle(name, minutes);
    const costs = [];
    for (const [zoom, style] of [
      [1, 'painted'],
      [3, 'painted'],
      [9, 'painted'],
      [3, 'pixel'],
    ]) {
      costs.push(`${(await frameCost(zoom, style)).toFixed(1)} ms`);
    }
    await page.evaluate(() => window.automatonic.showAll());
    const shown = `${(await framesShown()).toFixed(0)} fps`;
    const { perTick, speed, count } = await simulation();
    row([name, count, ...costs, shown, `${perTick.toFixed(2)} ms`, `${speed.toFixed(0)}×`]);
  }
  const quality = await page.evaluate(() => window.automatonic.painter.quality);
  console.log(`\npicture quality ended at ${quality.toFixed(2)}`);
}

try {
  await until(() => window.automatonic?.snapshot);
  const gpu = await page.evaluate(() => {
    const { gl } = window.automatonic.painter;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  });
  console.log(`${width}×${height} on ${gpu}\n`);
  if (options.passes) {
    await settle(options.world ?? 'First Drop', 6);
    for (const zoom of [1, 3, 9]) {
      const costs = await passCosts(zoom, options.style ?? 'painted');
      if (!costs) throw new Error('this browser has no timers for its graphics card');
      const list = Object.entries(costs).sort((a, b) => b[1] - a[1]);
      const total = list.reduce((sum, [, ms]) => sum + ms, 0);
      const parts = list.map(([name, ms]) => `${name} ${ms.toFixed(1)}`).join(', ');
      console.log(`${zoom}× closer: ${total.toFixed(1)} ms | ${parts}`);
    }
  } else await everything();
  if (problems.length) console.log(problems.join('\n'));
} finally {
  await close();
}
