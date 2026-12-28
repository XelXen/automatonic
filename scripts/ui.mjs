// Takes a picture of every part of the interface, to judge them side by side:
//
//   npm run ui -- out/ui size=1600x1000 only=bodies,card seed=4 skip=4000
//
// Without `only` it goes through all of them. recipe="Deep Winter" picks a world from the
// cookbook instead of a seed, skip=11250 (ticks) ends at midnight, and type=webp makes
// smaller files. A window as small as a phone is touched with fingers, and may have a notch:
//
//   npm run ui -- out/ui size=393x852 ratio=2 notch=59,0,34,0
//   npm run ui -- out/ui size=852x393 ratio=2 notch=0,59,21,59
import { mkdirSync } from 'node:fs';
import { openGame, photograph } from './browser.mjs';
import { choose } from './choose.mjs';

const [folder = 'out/ui', ...rest] = process.argv.slice(2);
const options = Object.fromEntries(rest.map((pair) => pair.split('=')));
const [width, height] = (options.size ?? '1600x1000').split('x').map(Number);

/** Each scene runs in the page, starting from the plain table. */
const SCENES = {
  table: () => {},
  sky: ({ state }) => {
    state.shelf.value = 'sky';
  },
  water: ({ state }) => {
    state.shelf.value = 'water';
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
  credits: ({ state }) => {
    state.panel.value = 'credits';
  },
  sketch: ({ game }) => {
    game.openSketch(game.core.sketch(8, 5), 'Vermilion Snapper');
    setTimeout(() => {
      const { state } = window.scene;
      state.sketch.value = { ...state.sketch.value, picked: 1 };
    }, 100);
  },
  welcome: ({ state }) => {
    state.welcome.value = true;
  },
  tour: ({ state }) => {
    state.tour.value = true;
  },
};

/** Milliseconds until there is something to see: notes fade in, and tours get going. */
const PATIENCE = { welcome: 3500, tour: 12_000, sketch: 3000 };

const names = choose(Object.keys(SCENES), options.only?.split(','));
mkdirSync(folder, { recursive: true });
const { page, problems, until, close } = await openGame({
  width,
  height,
  ratio: Number(options.ratio ?? 1),
  touch: Math.min(width, height) < 600,
  notch: options.notch?.split(',').map(Number),
});
try {
  await until(() => window.automatonic?.snapshot);
  await page.evaluate(
    async ({ seed, recipe, skip, style }) => {
      const state = await import('/src/game/state.ts');
      const game = window.automatonic;
      window.scene = { game, state };
      state.tour.value = false;
      state.style.value = style;
      const { COOKBOOK } = await import('/src/game/cookbook.ts');
      const dish = COOKBOOK.find((dish) => dish.name === recipe);
      if (recipe && !dish) throw new Error(`the cookbook has no "${recipe}"`);
      game.create(dish ?? { seed, inks: {} });
      // In several steps, so that there is a history to look at.
      for (let i = 0; i < 12; i++) {
        game.sim.send({ type: 'skip', ticks: Math.round(skip / 12) });
        await new Promise((done) => setTimeout(done, 480));
      }
      while (state.clock.value.time < skip / 30) await new Promise(requestAnimationFrame);
      game.intro = 1;
      await new Promise((done) => setTimeout(done, 1500));
    },
    {
      seed: Number(options.seed ?? 4),
      recipe: options.recipe,
      skip: Number(options.skip ?? 9000),
      style: options.style ?? 'painted',
    },
  );
  for (const name of names) {
    await page.evaluate(() => {
      const { game, state } = window.scene;
      state.panel.value = null;
      state.shelf.value = null;
      state.sketch.value = null;
      state.tour.value = false;
      state.welcome.value = false;
      state.idle.value = false;
      game.showAll();
    });
    await page.mouse.move(width / 2 + Math.random() * 9, 60);
    await page.evaluate(`(${SCENES[name]})(window.scene)`);
    await page.waitForTimeout(PATIENCE[name] ?? 1000);
    const path = `${folder}/${name}.${options.type ?? 'png'}`;
    await photograph(page, path);
    console.log(path);
  }
} catch (error) {
  console.error(String(error));
  process.exitCode = 1;
} finally {
  for (const problem of problems.slice(0, 12)) console.error('page:', problem);
  await close();
}
