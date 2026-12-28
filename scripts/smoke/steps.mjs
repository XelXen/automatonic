// What both players of the smoke test share: steps that go on after a failure, with a
// picture of what went wrong.
import { mkdirSync } from 'node:fs';
import { openGame } from '../browser.mjs';

export const FOLDER = 'out/smoke';

/** Opens the finished game for one player. */
export async function play(player, options) {
  mkdirSync(FOLDER, { recursive: true });
  const game = await openGame({ ...options, built: true });
  game.page.setDefaultTimeout(5000);
  let failures = 0;

  const step = async (name, work) => {
    try {
      await work();
      console.log(`  ok   ${player}: ${name}`);
    } catch (error) {
      failures++;
      const picture = `${FOLDER}/${player}-${failures}.png`;
      await game.page.screenshot({ path: picture });
      const why = String(error.message ?? error).slice(0, 400);
      console.log(`FAILED ${player}: ${name}\n       ${why}\n       see ${picture}`);
    }
  };
  const finish = async () => {
    await game.close();
    process.exitCode = failures ? 1 : 0;
  };
  return { ...game, step, finish, wait: (ms) => game.page.waitForTimeout(ms) };
}
