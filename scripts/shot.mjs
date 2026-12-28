// Takes a picture of a certain moment of a certain world:
//
//   npm run shot -- out/meadow.png seed=4 skip=3000 views=1,4@10x-5,9@jaw sun=70
//
// Every view becomes a picture of its own: a zoom relative to the whole drop, then
// perhaps a place, or the name of a part to look for. `style=pixel` changes the look.
// Everything else is taken for the level of an ink in percent.
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { openGame, photograph } from './browser.mjs';

const [file = 'out/shot.png', ...rest] = process.argv.slice(2);
const options = Object.fromEntries(rest.map((pair) => pair.split('=')));
const take = (key, fallback) => {
  const value = options[key];
  delete options[key];
  return value ?? fallback;
};
const [width, height] = take('size', '1600x1000').split('x').map(Number);
const ratio = Number(take('ratio', '1'));
const views = take('views', '1').split(',');
const settings = {
  seed: Number(take('seed', '4')),
  skip: Number(take('skip', '3000')),
  style: take('style', 'painted'),
  run: Number(take('run', '20')),
  ui: take('ui', '0') === '1',
  inks: Object.fromEntries(Object.entries(options).map(([k, v]) => [k, Number(v) / 100])),
};

const { page, problems, until, close } = await openGame({ width, height, ratio });
try {
  await until(() => window.automatonic?.snapshot);
  const info = await page.evaluate(async (settings) => {
    const { PARTS } = await import('/src/sim/schema.ts');
    const { partOf } = await import('/src/render/extents.ts');
    const state = await import('/src/game/state.ts');
    const game = window.automatonic;
    state.style.value = settings.style;
    state.tour.value = false;
    state.hidden.value = !settings.ui;
    game.create({ seed: settings.seed, inks: settings.inks });
    // Skip most of the way in one go, then play the rest, so that stains, effects
    // and nights have the time to build up.
    game.sim.send({ type: 'skip', ticks: settings.skip });
    const want = settings.skip + settings.run * 16;
    state.speed.value = 16;
    await new Promise((done) => {
      const check = () => {
        const tick = game.snapshot?.headerBits[0] ?? 0;
        if (tick >= want && tick < want + 5000) done();
        else requestAnimationFrame(check);
      };
      check();
    });
    state.speed.value = 1;
    await new Promise((done) => setTimeout(done, 900));
    state.paused.value = true;
    game.intro = 1;
    const s = game.snapshot;
    window.look = (view) => {
      const [zoom, where = '0x0'] = view.split('@');
      let [x, y] = where.split('x').map(Number);
      const part = PARTS.findIndex((p) => p.name === where);
      if (part >= 0) {
        const cells = (row) => Array.from({ length: 16 }, (_, c) => (row * 16 + c) * 8);
        const has = (row) =>
          cells(row).some((k) => s.cells[k + 4] > 0.3 && partOf(s.cells[k + 5]) === part);
        const row = Array.from({ length: s.count }, (_, r) => r).find(has) ?? 0;
        [x, y] = [s.creatures[row * 32 + 2], s.creatures[row * 32 + 3]];
      }
      game.camera.aim(x, y, game.camera.fitScale * Number(zoom));
      game.camera.jump();
    };
    const gl = game.painter.canvas.getContext('webgl2');
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      gpu: gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
      creatures: s.count,
      motes: s.moteCount,
      time: s.header[1],
      frames: game.frames,
      glError: gl.getError(),
      took: Math.round(performance.now()),
    };
  }, settings);
  mkdirSync(dirname(file), { recursive: true });
  if (!settings.ui) await page.addStyleTag({ content: '#app { display: none }' });
  for (const [i, view] of views.entries()) {
    await page.evaluate((view) => window.look(view), view);
    await page.waitForTimeout(250);
    const path = views.length > 1 ? file.replace('.', `-${i + 1}.`) : file;
    await photograph(page, path);
    console.log(path, view);
  }
  console.log(JSON.stringify(info));
} catch (error) {
  console.error(String(error));
  process.exitCode = 1;
} finally {
  for (const problem of problems.slice(0, 12)) console.error('page:', problem);
  await close();
}
