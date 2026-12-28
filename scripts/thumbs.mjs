// Paints the pictures in the recipe book, each world at a moment that shows what is
// special about it: npm run thumbs, or npm run thumbs -- "Long Night" "Teeth"
import { mkdirSync, writeFileSync } from 'node:fs';
import { openGame } from './browser.mjs';

const FOLDER = 'public/recipes';
/** Painted at this size, and saved at half of it. */
const [WIDTH, HEIGHT] = [960, 600];
const HANDS = 5;

/**
 * `at` is in simulated minutes: noon is every 2.5 of them, midwinter at 4 and 12.
 * `zoom` 1 shows the whole drop, and closer views look for a lively corner themselves.
 */
const SHOTS = {
  'First Drop': { at: 5, zoom: 7 },
  'The Meadow': { at: 7.5, zoom: 8 },
  'Long Night': { at: 8.75, zoom: 8 },
  Teeth: { at: 7.5, zoom: 9 },
  'Armour Race': { at: 10, zoom: 9 },
  'Two Pools': { at: 5, zoom: 1.55 },
  Whirlpool: { at: 5, zoom: 1.5 },
  'Black Smokers': { at: 6, zoom: 6 },
  'Deep Winter': { at: 5, zoom: 1.35 },
  Soup: { at: 7.5, zoom: 8 },
  Titans: { at: 7.5, zoom: 10 },
  Thunderstorm: { at: 8.6, zoom: 7 },
  'Last Light': { at: 9.4, zoom: 2.2 },
  'Odd Bodies': { at: 10, zoom: 8 },
  'Empty Water': { at: 2.2, zoom: 1.15 },
};

const wanted = process.argv.slice(2);
const names = Object.keys(SHOTS).filter((name) => wanted.length === 0 || wanted.includes(name));
mkdirSync(FOLDER, { recursive: true });

async function paint() {
  if (names.length === 0) return;
  const { page, problems, until, close } = await openGame({ width: WIDTH, height: HEIGHT });
  try {
    await until(() => window.automatonic?.snapshot);
    for (let name = names.shift(); name; name = names.shift()) {
      const picture = await page.evaluate(portray, { name, ...SHOTS[name] });
      const file = `${FOLDER}/${name.toLowerCase().replaceAll(' ', '-')}.webp`;
      const bytes = Buffer.from(picture, 'base64');
      writeFileSync(file, bytes);
      console.log(file, `${(bytes.length / 1024).toFixed(0)} kB`);
    }
    if (problems.length) console.log(problems.join('\n'));
  } finally {
    await close();
  }
}

/** Runs in the page. */
async function portray({ name, at, zoom }) {
  const game = window.automatonic;
  // From here on, nothing is drawn unless we ask for it.
  game.loop = () => {};
  const { COOKBOOK } = await import('/src/game/cookbook.ts');
  const { levelsOf } = await import('/src/game/recipe.ts');
  const { Snapshot, pack, CREATURE, HEADER } = await import('/src/sim/snapshot.ts');
  const { CREATURE_FLOATS } = await import('/src/sim/schema.ts');
  const { Effects } = await import('/src/render/effects.ts');
  const { core, painter } = game;
  const { seed, inks, empty } = COOKBOOK.find((dish) => dish.name === name);
  const effects = new Effects();
  const TICK = 1 / 30;
  const look = () => new Snapshot(pack(core.publish()));

  // The last seconds are painted, so that water has stains and ripples like in the game.
  const calm = 240;
  core.create(seed, levelsOf(inks), empty ?? false);
  core.tick(Math.round((at * 60) / TICK) - calm);
  painter.clear();
  Object.assign(painter, { style: 'painted', quality: 1 });

  const first = look();
  const fit = Math.min(painter.canvas.width, painter.canvas.height) / 2.16;
  const scale = (fit / first.header[HEADER.radius]) * zoom;
  const [w, h] = [painter.canvas.width / scale / 2, painter.canvas.height / scale / 2];

  // Somewhere with many kinds of creatures, and best of all with some that swim.
  const { creatures, creatureBits, count } = first;
  const all = Array.from({ length: count }, (_, row) => {
    const k = row * CREATURE_FLOATS;
    return {
      x: creatures[k + CREATURE.x],
      y: creatures[k + CREATURE.y],
      reach: creatures[k + CREATURE.reach],
      swims: (creatures[k + CREATURE.mood] & 4) !== 0,
      species: creatureBits[k + CREATURE.species],
    };
  });
  let best = { x: 0, y: 0, score: 0 };
  if (zoom > 2) {
    for (const { x, y } of all) {
      const seen = all.filter((c) => Math.abs(c.x - x) < w * 0.8 && Math.abs(c.y - y) < h * 0.8);
      const kinds = new Set(seen.map((c) => c.species)).size;
      const swimmers = seen.filter((c) => c.swims).reduce((sum, c) => sum + c.reach, 0);
      const shore = Math.hypot(x, y) / first.header[HEADER.radius];
      const score = kinds + swimmers * 0.35 + seen.length * 0.05 - (shore > 0.8 ? 6 : 0);
      if (score > best.score) best = { x, y, score };
    }
  }

  const step = 4;
  for (let done = 0; done < calm; done += step) {
    core.tick(step);
    const snapshot = look();
    const time = snapshot.header[HEADER.time];
    effects.react(snapshot, step * TICK, () => 0.55);
    painter.upload(snapshot, step * TICK, effects);
    effects.update(time, []);
    painter.draw({ ...best, scale }, { time, dt: step * TICK, glide: 1, intro: 1 }, effects);
  }

  const small = new OffscreenCanvas(painter.canvas.width / 2, painter.canvas.height / 2);
  const context = small.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(painter.canvas, 0, 0, small.width, small.height);
  const blob = await small.convertToBlob({ type: 'image/webp', quality: 0.84 });
  let text = '';
  for (const byte of new Uint8Array(await blob.arrayBuffer())) text += String.fromCharCode(byte);
  return btoa(text);
}

await Promise.all(Array.from({ length: Math.min(HANDS, names.length) }, paint));
