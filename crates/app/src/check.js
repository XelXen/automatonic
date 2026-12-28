// The part of `--check` that happens in the page. See check.rs.
{
  const problems = [];
  const note = (...words) => problems.push(words.map((w) => String(w?.stack ?? w)).join(' '));
  window.addEventListener('error', (event) => note(event.error ?? event.message));
  window.addEventListener('unhandledrejection', (event) => note(event.reason));
  for (const level of ['error', 'warn']) {
    const say = console[level].bind(console);
    console[level] = (...words) => {
      note(...words);
      say(...words);
    };
  }

  const pause = (ms) => new Promise((done) => setTimeout(done, ms));
  const until = async (test, seconds) => {
    const end = performance.now() + seconds * 1000;
    while (!test() && performance.now() < end) await pause(100);
    return Boolean(test());
  };
  const framesPerSecond = async (seconds) => {
    let frames = 0;
    const count = () => {
      frames++;
      requestAnimationFrame(count);
    };
    requestAnimationFrame(count);
    await pause(seconds * 1000);
    return Math.round(frames / seconds);
  };

  const look = async () => {
    const lives = await until(() => window.automatonic?.snapshot?.count > 0, 60);
    const { automatonic: game, workshop } = window;
    const soaked = lives && (await until(() => game.intro >= 1, 60));
    const before = lives ? workshop.state.clock.value.time : 0;
    const fps = lives ? await framesPerSecond(4) : 0;
    const moves = lives && workshop.state.clock.value.time > before;
    const gl = document.querySelector('canvas')?.getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    const picture = lives ? await game.photo() : null;
    const fine = lives && soaked && moves && picture && problems.length === 0;
    const facts = {
      fine: Boolean(fine),
      lives,
      soaked,
      moves,
      creatures: game?.snapshot?.count ?? 0,
      framesPerSecond: fps,
      window: [innerWidth, innerHeight, devicePixelRatio],
      graphics: gl ? gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) : 'none',
      engine: navigator.userAgent,
      // The game gets by without these, but it is good to know.
      copies: 'clipboard' in navigator,
      staysAwake: 'wakeLock' in navigator,
      problems,
    };
    // Headers only carry plain letters.
    const plain = JSON.stringify(facts).replace(/[^\x20-\x7e]+/g, ' ');
    const headers = { fine: fine ? 'yes' : 'no', facts: plain };
    const body = picture ? await picture.arrayBuffer() : {};
    await window.__TAURI_INTERNALS__.invoke('report', body, { headers });
  };
  window.addEventListener('load', look);
}
