// Somebody with fingers and a small screen. See ../smoke.mjs.
import assert from 'node:assert/strict';
import { FOLDER, play } from './steps.mjs';

const { page, problems, until, step, wait, finish } = await play('phone', {
  width: 390,
  height: 844,
  ratio: 2,
  touch: true,
});

try {
  await until(() => window.automatonic?.snapshot);
  await wait(4500);
  const fingers = await page.context().newCDPSession(page);
  /** Fingers that go down, move along `path` together, and come up again. */
  const touch = async (...paths) => {
    const at = (t) =>
      paths.map(([from, to], id) => ({
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t,
        id,
      }));
    const send = (type, touchPoints) =>
      fingers.send('Input.dispatchTouchEvent', { type, touchPoints });
    await send('touchStart', at(0));
    for (let i = 1; i <= 10; i++) await send('touchMove', at(i / 10));
    await send('touchEnd', []);
    await wait(300);
  };
  const ask = (question) => page.evaluate(question);
  const jar = (name) => page.locator('.jar', { hasText: name });
  const vial = async (name) => {
    const box = await page.locator(`.vial[aria-label="${name}"] .tube`).boundingBox();
    return (height) => ({ x: box.x + box.width / 2, y: box.y + box.height * height });
  };

  await step('swiping over the vials scrolls them and pours nothing', async () => {
    await jar('Bodies').tap();
    await wait(500);
    const tail = await vial('Tail');
    await touch([tail(0.5), (await vial('Leaf'))(0.55)]);
    const { scrolled, hash } = await ask(() => ({
      scrolled: document.querySelector('.vials').scrollLeft,
      hash: location.hash,
    }));
    assert.ok(scrolled > 60, `scrolled by ${scrolled}`);
    assert.match(hash, /^#seed=\d+$/);
  });

  await step('a finger going up pours', async () => {
    // The row still glides from the swipe.
    await wait(1500);
    const visible = await ask(() => {
      const vials = [...document.querySelectorAll('.vial')];
      return vials.find((v) => v.getBoundingClientRect().left > 60).getAttribute('aria-label');
    });
    const tube = await vial(visible);
    await touch([tube(0.6), tube(0.25)]);
    await wait(300);
    assert.match(await ask(() => location.hash), /^#seed=\d+&\w+=\d+$/);
    await jar('Bodies').tap();
    await wait(500);
  });

  await step('two fingers zoom, and a tap opens a card', async () => {
    const scale = () => ask(() => window.automatonic.camera.goal.scale);
    const before = await scale();
    const near = (x) => ({ x, y: 400 });
    await touch([near(170), near(60)], [near(220), near(330)]);
    assert.ok((await scale()) > before * 1.8, `from ${before} to ${await scale()}`);
    await wait(600);
    const spot = await ask(() => {
      const { snapshot, camera } = window.automatonic;
      const all = Array.from({ length: snapshot.count }, (_, row) => {
        const { x, y, reach } = window.automatonic.whereIs(row);
        return { ...camera.toScreen(x, y), reach };
      });
      const free = all.filter((c) => Math.hypot(c.x - 195, c.y - 350) < 150);
      return free.sort((a, b) => b.reach - a.reach)[0];
    });
    await page.touchscreen.tap(spot.x, spot.y);
    await wait(600);
    assert.ok(await page.locator('.specimen h2').isVisible());
    await page.screenshot({ path: `${FOLDER}/phone.png` });
  });

  await step('the first touch after a while only brings the tools back', async () => {
    await ask(() => {
      const { state } = window.workshop;
      state.selected.value = 0;
      state.tool.value = 'strike';
      const game = window.automatonic;
      const { touch } = game;
      window.touches = 0;
      game.touch = (...args) => {
        window.touches++;
        touch.apply(game, args);
      };
    });
    await until(() => window.workshop.state.idle.value);
    const tap = () => page.touchscreen.tap(195, 300);
    await tap();
    assert.deepEqual(await ask(() => [window.workshop.state.idle.value, window.touches]), [
      false,
      0,
    ]);
    await tap();
    assert.equal(await ask(() => window.touches), 1);
  });

  await step('the browser has nothing to complain about', async () => {
    assert.deepEqual(problems, []);
  });
} finally {
  await finish();
}
