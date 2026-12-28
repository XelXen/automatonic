// Draws exact stills of one fixed moment into out/stills, and tells how much they differ
// from earlier ones. For changing shaders without changing the picture:
//
//   npm run stills -- before
//   npm run stills -- after before
//
// Two runs of the same code come out the same, give or take one step of brightness.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { openGame } from './browser.mjs';

const FOLDER = 'out/stills';
const [WIDTH, HEIGHT] = [1600, 1000];
/** Pixels per world unit, and the point in the middle. */
const VIEWS = [
  { name: 'all', scale: 7, x: 0, y: 0, style: 'painted' },
  { name: 'near', scale: 21, x: -20, y: 10, style: 'painted' },
  { name: 'close', scale: 63, x: 15, y: -20, style: 'painted' },
  { name: 'closest', scale: 98, x: -14, y: 24, style: 'painted' },
  { name: 'pixel', scale: 21, x: -20, y: 10, style: 'pixel' },
];
const [tag = 'now', earlier] = process.argv.slice(2);

mkdirSync(FOLDER, { recursive: true });
const { page, problems, until, close } = await openGame({ width: WIDTH, height: HEIGHT });
try {
  await until(() => window.automatonic?.snapshot);
  await page.evaluate(async () => {
    const game = window.automatonic;
    // From here on, nothing is drawn unless we ask for it.
    game.loop = () => {};
    await new Promise((resolve) => setTimeout(resolve, 100));
    const { Snapshot, pack } = await import('/src/sim/snapshot.ts');
    const { Effects } = await import('/src/render/effects.ts');
    const { levelsOf } = await import('/src/game/recipe.ts');
    game.core.create(6, levelsOf({}), false);
    game.core.tick(9000);
    game.painter.clear();
    game.painter.upload(new Snapshot(pack(game.core.publish())), 1, new Effects());
    window.effects = new Effects();
  });
  for (const view of VIEWS) {
    const { png, raw } = await page.evaluate(async (view) => {
      const { painter } = window.automatonic;
      const { gl, canvas } = painter;
      const draw = () => {
        Object.assign(painter, { style: view.style, quality: 1, night: 0 });
        painter.draw(view, { time: 10, dt: 9, glide: 0.5, intro: 1 }, window.effects);
      };
      const text = (bytes) => {
        let all = '';
        for (let i = 0; i < bytes.length; i += 32768) {
          all += String.fromCharCode(...bytes.subarray(i, i + 32768));
        }
        return btoa(all);
      };
      draw();
      const blob = await new Promise((resolve) => canvas.toBlob(resolve));
      draw();
      const raw = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, raw);
      return { png: text(new Uint8Array(await blob.arrayBuffer())), raw: text(raw) };
    }, view);
    const now = Buffer.from(raw, 'base64');
    writeFileSync(`${FOLDER}/${tag}-${view.name}.png`, Buffer.from(png, 'base64'));
    writeFileSync(`${FOLDER}/${tag}-${view.name}.raw`, now);
    const other = `${FOLDER}/${earlier}-${view.name}.raw`;
    if (!earlier || !existsSync(other)) continue;

    const then = readFileSync(other);
    let [sum, worst, visible] = [0, 0, 0];
    for (let i = 0; i < now.length; i += 4) {
      const off = Math.max(...[0, 1, 2].map((k) => Math.abs(now[i + k] - then[i + k])));
      sum += off;
      worst = Math.max(worst, off);
      if (off > 8) visible++;
    }
    const pixels = now.length / 4;
    console.log(
      view.name.padEnd(8),
      `off by ${(sum / pixels).toFixed(2)} of 255 on average, ${worst} at worst,`,
      `${((visible / pixels) * 100).toFixed(2)} % visibly`,
    );
  }
  if (problems.length) console.log(problems.join('\n'));
} finally {
  await close();
}
