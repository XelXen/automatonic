// Paints a contact sheet of every founding body plan and a few of its descendants,
// to judge how parts look: npm run sheet -- out/sheet.png
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { openGame } from './browser.mjs';

const [file = 'out/sheet.png', columns = '8', from = '0', to = '12'] = process.argv.slice(2);
const { page, problems, until, close } = await openGame({ width: 1600, height: 1000 });
try {
  await until(() => window.automatonic?.snapshot);
  const size = 190;
  const height = await page.evaluate(
    async ({ columns, from, to, size }) => {
      const { Core } = await import('/src/sim/core.ts');
      const { pack, Snapshot } = await import('/src/sim/snapshot.ts');
      const { painter, sim } = window.automatonic;
      sim.setSpeed(0);
      const core = await Core.load();
      const sheet = document.createElement('canvas');
      sheet.width = columns * size;
      sheet.height = (to - from) * size;
      Object.assign(sheet.style, { position: 'fixed', inset: 0, zIndex: 9, background: '#8fc9c4' });
      const paint = sheet.getContext('2d');
      const other = document.createElement('canvas');
      other.width = other.height = size;
      for (let row = 0; row < to - from; row++) {
        for (let column = 0; column < columns; column++) {
          let genome = core.sketch(from + row, 11 + column * 7);
          // The right half shows what evolution makes of them.
          const steps = Math.max(0, column - columns / 2 + 1) * 6;
          for (let i = 0; i < steps; i++) genome = core.mutate(genome, column * 100 + i, 1.5);
          const model = new Snapshot(pack(core.pose(genome, 0.2)));
          other.getContext('2d').putImageData(await painter.portrait(model, size), 0, 0);
          paint.drawImage(other, column * size, row * size);
        }
      }
      document.body.append(sheet);
      return sheet.height;
    },
    { columns: Number(columns), from: Number(from), to: Number(to), size },
  );
  mkdirSync(dirname(file), { recursive: true });
  await page.setViewportSize({ width: Number(columns) * size, height });
  await page.screenshot({ path: file });
  console.log(file);
} catch (error) {
  console.error(String(error));
  process.exitCode = 1;
} finally {
  for (const problem of problems.slice(0, 8)) console.error('page:', problem);
  await close();
}
