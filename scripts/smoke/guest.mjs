// Somebody who plays in a frame of another page, where nothing can be stored, downloaded or
// made as large as the screen. See ../smoke.mjs.
import assert from 'node:assert/strict';
import { FOLDER, play } from './steps.mjs';

const { page, stage, problems, until, step, wait, finish } = await play('guest', {
  width: 1000,
  height: 700,
  guest: true,
});
const button = (name) => stage.getByRole('button', { name, exact: true });
const field = stage.locator('.share input');

try {
  await until(() => window.automatonic?.snapshot);

  await step('the drop lives although nothing can be stored', async () => {
    await wait(4500);
    assert.ok((await stage.evaluate(() => window.automatonic.snapshot.count)) > 20);
  });

  await step('recipes come and go without an address', async () => {
    await button('Share').click();
    assert.match(await field.inputValue(), /^seed=\d+$/);
    await field.fill('seed=88&jaw=90');
    await field.press('Enter');
    await wait(900);
    assert.equal(await stage.evaluate(() => location.hash), '#seed=88&jaw=90');
  });

  await step('a picture appears where it can be saved by hand', async () => {
    await button('Share').click();
    await button('Take a picture').click();
    const photo = stage.locator('.photo');
    await photo.waitFor();
    assert.ok((await photo.evaluate((img) => img.decode().then(() => img.naturalWidth))) > 500);
    await page.screenshot({ path: `${FOLDER}/guest.png` });
    await button('Close').click();
  });

  await step('full screen is refused politely', async () => {
    await wait(500);
    await page.mouse.move(500, 300);
    await page.keyboard.press('f');
    await stage.locator('.notice').waitFor();
  });

  await step('the browser has nothing else to complain about', async () => {
    const others = problems.filter((problem) => !problem.includes('fullscreen is not allowed'));
    assert.deepEqual(others, []);
  });
} finally {
  await finish();
}
