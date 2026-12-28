// Takes a picture of every part of the interface, to judge them side by side:
//
//   npm run ui -- out/ui size=1600x1000 only=tray,card seed=4 skip=4000
//
// Without `only` it goes through all of them.
import { mkdirSync } from 'node:fs';
import { openGame } from './browser.mjs';

const [folder = 'out/ui', ...rest] = process.argv.slice(2);
const options = Object.fromEntries(rest.map((pair) => pair.split('=')));
const [width, height] = (options.size ?? '1600x1000').split('x').map(Number);
const only = options.only?.split(',');

/** Each scene runs in the page, starting from the plain table. */
const SCENES = {
  table: () => {},
  sky: ({ state }) => {
    state.shelf.value = 'sky';
  },
  bodies: ({ state }) => {
    state.shelf.value = 'bodies';
  },
  fate: ({ state }) => {
    state.shelf.value = 'fate';
  },
  card: ({ game, state }) => {
    game.meetSpecies(state.living.value.find((s) => s.diet !== 'light')?.id);
  },
  recipes: ({ state }) => {
    state.panel.value = 'recipes';
  },
  story: ({ state }) => {
    state.panel.value = 'story';
  },
  share: ({ state }) => {
    state.panel.value = 'share';
  },
  about: ({ state }) => {
    state.panel.value = 'about';
  },
  sketch: ({ game }) => {
    game.openSketch(game.core.sketch(8, 5), 'Vermilion Snapper');
    setTimeout(() => {
      const { state } = window.scene;
      state.sketch.value = { ...state.sketch.value, picked: 1 };
    }, 100);
  },
  tour: ({ state }) => {
    state.tour.value = true;
  },
};

mkdirSync(folder, { recursive: true });
const { page, problems, until, close } = await openGame({
  width,
  height,
  ratio: Number(options.ratio ?? 1),
});
try {
  await until(() => window.automatonic?.snapshot);
  await page.evaluate(
    async ({ seed, skip, style }) => {
      const state = await import('/src/game/state.ts');
      const game = window.automatonic;
      window.scene = { game, state };
      state.tour.value = false;
      state.style.value = style;
      game.create({ seed, inks: {} });
      // In several steps, so that there is a history to look at.
      for (let i = 0; i < 12; i++) {
        game.sim.send({ type: 'skip', ticks: Math.round(skip / 12) });
        await new Promise((done) => setTimeout(done, 480));
      }
      game.intro = 1;
      await new Promise((done) => setTimeout(done, 1500));
    },
    {
      seed: Number(options.seed ?? 4),
      skip: Number(options.skip ?? 9000),
      style: options.style ?? 'painted',
    },
  );
  for (const [name, scene] of Object.entries(SCENES)) {
    if (only && !only.includes(name)) continue;
    await page.evaluate(() => {
      const { game, state } = window.scene;
      state.panel.value = null;
      state.shelf.value = null;
      state.sketch.value = null;
      state.tour.value = false;
      state.idle.value = false;
      game.showAll();
    });
    await page.mouse.move(width / 2 + Math.random() * 9, 60);
    await page.evaluate(`(${scene})(window.scene)`);
    // The interface steps back after a while, and the camera gets going.
    await page.waitForTimeout(name === 'tour' ? 12_000 : 1000);
    await page.screenshot({ path: `${folder}/${name}.png` });
    console.log(`${folder}/${name}.png`);
  }
} catch (error) {
  console.error(String(error));
  process.exitCode = 1;
} finally {
  for (const problem of problems.slice(0, 12)) console.error('page:', problem);
  await close();
}
