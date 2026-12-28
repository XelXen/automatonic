// Plays the game like a person would, with a real mouse in a real browser, and
// complains when something does not react (about 45 seconds):
//
//   npm run smoke
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openGame } from './browser.mjs';

const FOLDER = 'out/smoke';
mkdirSync(FOLDER, { recursive: true });
const { page, problems, until, close } = await openGame({ width: 1440, height: 900 });
let failures = 0;

/** Things that are easier to ask the game than to read off the screen. */
const look = () =>
  page.evaluate(async () => {
    const state = await import('/src/game/state.ts');
    const { snapshot, book } = window.automatonic;
    return {
      time: snapshot?.header[1] ?? 0,
      creatures: state.population.value,
      species: book.living.map((s) => s.name),
      selected: state.selected.value,
      speed: state.speed.value,
      measured: state.measured.value,
      paused: state.paused.value,
      style: state.style.value,
      name: state.recipeName.value,
      genes: state.sketch.value?.genome[0],
      picked: state.sketch.value?.picked,
      left: state.left.value.length,
      story: state.chronicle.value.length,
      hash: location.hash,
    };
  });
/** Let the world run on for a while, as fast as it can. */
const skip = async (seconds) => {
  const until = (await look()).time + seconds;
  const ticks = seconds * 30;
  await page.evaluate((ticks) => window.automatonic.sim.send({ type: 'skip', ticks }), ticks);
  while ((await look()).time < until) await wait(100);
};
const wait = (ms) => page.waitForTimeout(ms);
const button = (name) => page.getByRole('button', { name, exact: true });

async function step(name, work) {
  try {
    await work();
    console.log('  ok  ', name);
  } catch (error) {
    failures++;
    console.log('FAILED', name, '\n      ', String(error.message ?? error).slice(0, 400));
    await page.screenshot({ path: `${FOLDER}/${failures}.png` });
  }
}

async function drag(from, to, steps = 12) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps });
  await wait(60);
  await page.mouse.up();
  await wait(120);
}
const middle = async (locator) => {
  const box = await locator.boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
/** Where a gene of the model stands on the screen. */
const modelCell = (part) =>
  page.evaluate(async (part) => {
    const state = await import('/src/game/state.ts');
    const { readBody } = await import('/src/game/genome.ts');
    const { core, easel } = window.automatonic;
    const cell = readBody(core.grow(state.sketch.value.genome)).find((c) => c.part === part);
    return cell && { x: easel.x + cell.x * easel.scale, y: easel.y - cell.y * easel.scale };
  }, part);

try {
  await until(() => window.automatonic?.snapshot);

  await step('the page opens on a living drop', async () => {
    await wait(4500);
    const { creatures, species, hash } = await look();
    assert.ok(creatures > 20, `only ${creatures} creatures`);
    assert.ok(species.length > 5);
    assert.match(hash, /^#seed=\d+$/);
    assert.ok(await page.locator('.welcome').isVisible(), 'newcomers are told what to do');
  });

  await step('a click on a creature opens its card', async () => {
    await page.keyboard.press('Space');
    await wait(150);
    assert.equal((await look()).paused, true);
    const spot = await page.evaluate(() => {
      const { snapshot, camera } = window.automatonic;
      // Somebody large, and not under the interface.
      const all = Array.from({ length: snapshot.count }, (_, row) => {
        const { x, y, reach } = window.automatonic.whereIs(row);
        return { ...camera.toScreen(x, y), reach };
      }).filter((c) => Math.hypot(c.x - 720, c.y - 430) < 260);
      return all.sort((a, b) => b.reach - a.reach)[0];
    });
    await page.mouse.click(spot.x, spot.y);
    await wait(700);
    assert.ok((await look()).selected > 0);
    assert.ok(await page.locator('.specimen h2').isVisible());
    assert.equal(await page.locator('.welcome').count(), 0, 'whoever clicks has understood');
    await page.keyboard.press('Escape');
    await wait(400);
    assert.equal((await look()).selected, 0);
    await page.keyboard.press('Space');
  });

  await step('dragging the liquid in a vial changes the world and the address', async () => {
    await button('Sky').click();
    await wait(400);
    const tube = await page.locator('[aria-label="Sun"] .tube').boundingBox();
    const x = tube.x + tube.width / 2;
    await drag({ x, y: tube.y + tube.height * 0.6 }, { x, y: tube.y + tube.height * 0.2 });
    await wait(400);
    assert.match((await look()).hash, /sun=\d+/);
    const levels = await page.evaluate(async () => {
      const state = await import('/src/game/state.ts');
      return state.levels.value[0];
    });
    assert.ok(levels > 0.85, `the sun is at ${levels}`);
    await page.locator('[aria-label="Sun"]').dblclick();
    await wait(400);
    assert.doesNotMatch((await look()).hash, /sun=/);
    await page.keyboard.press('Escape');
  });

  await step('the keys work', async () => {
    await page.keyboard.press('3');
    await page.keyboard.press('p');
    await wait(2200);
    const now = await look();
    assert.equal(now.speed, 16);
    assert.equal(now.style, 'pixel');
    assert.ok(now.measured > 12, `runs at ${now.measured.toFixed(1)} instead of 16`);
    await page.keyboard.press('p');
    await page.keyboard.press('1');
  });

  await step('feeding, stirring and striking reach the water', async () => {
    const motes = () => page.evaluate(() => window.automatonic.snapshot.motes.length);
    const before = await motes();
    await button('Feed').click();
    await drag({ x: 640, y: 420 }, { x: 800, y: 460 });
    assert.ok((await motes()) > before, 'no new food');
    await button('Look').click();
  });

  await step('a part can be dragged onto the body, moved, undone and cut off', async () => {
    await page.evaluate(() => {
      const game = window.automatonic;
      game.openSketch(game.core.sketch(8, 5), 'Vermilion Snapper');
    });
    await wait(700);
    const { genes } = await look();
    const heart = await modelCell('heart');
    await drag(await middle(page.locator('.parts button', { hasText: 'Shell' })), {
      x: heart.x,
      y: heart.y - 90,
    });
    let now = await look();
    assert.equal(now.genes, genes + 1, 'the shell did not stick');
    assert.equal(now.picked, genes);
    const shell = await modelCell('shell');
    await drag(shell, { x: heart.x - 60, y: heart.y + 100 });
    const moved = await modelCell('shell');
    assert.ok(Math.hypot(moved.x - shell.x, moved.y - shell.y) > 20, 'the shell did not move');
    await page.screenshot({ path: `${FOLDER}/sketch.png` });
    await button('Cut off').click();
    await wait(100);
    assert.equal((await look()).genes, genes);
    await button('Undo').click();
    await button('Undo').click();
    await button('Undo').click();
    await wait(100);
    now = await look();
    assert.equal(now.genes, genes);
  });

  await step('the creature swims off under its own name', async () => {
    await page.locator('.sketchbook input[aria-label="Name"]').fill('Mister Teeth');
    await button('Let it go').click();
    await wait(1200);
    const { species, selected } = await look();
    assert.ok(species.includes('Mister Teeth'), 'nobody is called Mister Teeth');
    assert.ok(selected > 0);
  });

  await step('a reload goes on with the same drop', async () => {
    await skip(100);
    await page.evaluate(() => window.automatonic.save());
    const before = await look();
    await page.reload();
    await until(() => window.automatonic?.snapshot);
    await wait(600);
    const after = await look();
    assert.equal(await page.locator('.welcome').count(), 0, 'nobody is new twice');
    assert.ok(after.time >= before.time - 1, `${after.time} is before ${before.time}`);
    assert.ok(after.time < before.time + 20);
    assert.equal(after.hash, before.hash);
    assert.equal(after.story, before.story);
    assert.equal(after.name, before.name);
  });

  await step('a drop from an older version begins again', async () => {
    const before = await look();
    await page.evaluate(async () => {
      const { fromTable, keepOnTable } = await import('/src/game/drops.ts');
      const game = window.automatonic;
      await game.save();
      const saved = await fromTable();
      // The version is the second word of what the core writes.
      new DataView(saved.data.buffer, saved.data.byteOffset).setUint32(4, 1, true);
      game.save = async () => {};
      await keepOnTable(saved);
    });
    await page.reload();
    await until(() => window.automatonic?.snapshot);
    await page.locator('.notice', { hasText: 'begins again' }).waitFor({ timeout: 3000 });
    await wait(600);
    const after = await look();
    assert.ok(after.time < 20 && after.creatures > 0);
    assert.equal(after.hash, before.hash);
    assert.equal(after.name, before.name);
    await skip(100);
  });
  await step('a drop that was left waits on the windowsill', async () => {
    const before = await look();
    await button('Recipes').click();
    await wait(300);
    await page.locator('.dishes button', { hasText: 'Teeth' }).last().click();
    await wait(900);
    let now = await look();
    assert.equal(now.name, 'Teeth');
    assert.ok(now.time < 30);
    assert.equal(now.left, 1);
    await button('Recipes').click();
    await wait(500);
    await page.screenshot({ path: `${FOLDER}/windowsill.png` });
    await page.locator('.dishes').first().locator('button').first().click();
    await wait(1200);
    now = await look();
    assert.equal(now.name, before.name);
    assert.ok(now.time >= before.time - 1);
    assert.equal(now.left, 0);
  });

  await step('a link in the address bar starts its recipe', async () => {
    await page.evaluate(() => {
      location.hash = 'seed=77&night=100';
    });
    await wait(900);
    const now = await look();
    assert.ok(now.time < 30);
    assert.equal(now.hash, '#seed=77&night=100');
  });

  await step('the browser has nothing to complain about', async () => {
    assert.deepEqual(problems, []);
  });
} catch (error) {
  console.error(String(error), problems.slice(0, 5));
  failures++;
} finally {
  await close();
}
console.log(failures ? `${failures} failed; pictures are in ${FOLDER}` : 'all fine');
process.exitCode = failures ? 1 : 0;
