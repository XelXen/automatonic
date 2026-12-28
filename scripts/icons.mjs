// Makes the icons of the app out of crates/app/icons/icon.svg, and the pictures that its
// installer shows out of the game itself (15 seconds):
//
//   npm run icons
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openGame } from './browser.mjs';

const FOLDER = 'crates/app/icons';
const drawing = readFileSync(`${FOLDER}/icon.svg`, 'utf8');

/** Macs want a tile with round corners, so there it is a sticker on a sheet of paper. */
const TILE = `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
    <defs>
      <linearGradient id="sheet" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fffaf0" />
        <stop offset="1" stop-color="#eadfca" />
      </linearGradient>
      <filter id="fibre" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="4" seed="8" />
        <feColorMatrix values="0 0 0 0 .5  0 0 0 0 .4  0 0 0 0 .3  .5 0 0 0 -.2" />
        <feComposite in2="SourceAlpha" operator="in" />
        <feMerge><feMergeNode in="SourceGraphic" /><feMergeNode /></feMerge>
      </filter>
    </defs>
    <rect x="100" y="100" width="824" height="824" rx="186" fill="url(#sheet)" filter="url(#fibre)" />
    <svg x="162" y="166" width="700" height="700" viewBox="0 0 1024 1024">${drawing}</svg>
  </svg>`;

const { page, problems, until, close } = await openGame({ width: 328, height: 628 });

/** Installers for Windows only know bitmaps. */
async function bitmap(png) {
  const bytes = await page.evaluate(
    async (png) => {
      const picture = await createImageBitmap(await (await fetch(png)).blob());
      const { width, height } = picture;
      const context = new OffscreenCanvas(width, height).getContext('2d');
      context.drawImage(picture, 0, 0);
      const { data } = context.getImageData(0, 0, width, height);
      const row = Math.ceil((width * 3) / 4) * 4;
      const file = new DataView(new ArrayBuffer(54 + row * height));
      file.setUint16(0, 0x424d);
      file.setUint32(2, file.byteLength, true);
      file.setUint32(10, 54, true);
      file.setUint32(14, 40, true);
      file.setInt32(18, width, true);
      file.setInt32(22, height, true);
      file.setUint16(26, 1, true);
      file.setUint16(28, 24, true);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const from = ((height - 1 - y) * width + x) * 4;
          // Blue comes first.
          for (let c = 0; c < 3; c++) file.setUint8(54 + y * row + x * 3 + c, data[from + 2 - c]);
        }
      }
      return Array.from(new Uint8Array(file.buffer));
    },
    `data:image/png;base64,${png.toString('base64')}`,
  );
  return Buffer.from(bytes);
}

/** Paints a drawing on nothing, or on a colour. */
async function paint(svg, width, height, colour) {
  const canvas = await page.context().browser().newPage({ viewport: { width, height } });
  await canvas.setContent(`<body style="margin: 0; background: ${colour ?? 'none'}">${svg}`);
  const png = await canvas.screenshot({ omitBackground: !colour });
  await canvas.close();
  return png;
}

try {
  await until(() => window.automatonic?.snapshot);
  // The first page of the installer: a young drop, looking into the picture from below.
  await page.evaluate(async () => {
    const { automatonic: game, workshop } = window;
    const { tour, welcome, paused, idle, near } = workshop.state;
    tour.value = false;
    welcome.value = false;
    game.sim.send({ type: 'skip', ticks: 5000 });
    await new Promise((done) => setTimeout(done, 5000));
    paused.value = true;
    const { camera } = game;
    const reach = camera.fitScale * 2.1;
    camera.aim(camera.goal.x - 70 / reach, camera.goal.y + 150 / reach, reach);
    await new Promise((done) => setTimeout(done, 2500));
    idle.value = true;
    near.value = false;
    // Installers shrink their pictures without care. Small letters would not survive that, and
    // the rest gets a little soft, so that no single pixel is missed.
    document.querySelector('.wordmark > :not(h1)').style.visibility = 'hidden';
    document.body.style.filter = 'blur(0.6px)';
    await new Promise((done) => setTimeout(done, 1500));
  });
  writeFileSync(`${FOLDER}/installer-side.bmp`, await bitmap(await page.screenshot()));

  const small = drawing.replace('width="1024" height="1024"', 'width="106" height="106"');
  const corner = `<div style="padding: 4px 6px 4px 188px; filter: blur(0.6px)">${small}</div>`;
  writeFileSync(`${FOLDER}/installer-top.bmp`, await bitmap(await paint(corner, 300, 114, '#fff')));

  // Tauri knows which sizes everybody wants.
  const table = mkdtempSync(join(tmpdir(), 'automatonic-icons-'));
  const tauri = join('node_modules', '@tauri-apps', 'cli', 'tauri.js');
  const make = async (svg, wanted) => {
    writeFileSync(join(table, 'big.png'), await paint(svg, 1024, 1024));
    execFileSync(process.execPath, [tauri, 'icon', join(table, 'big.png'), '-o', table]);
    for (const file of wanted) copyFileSync(join(table, file), `${FOLDER}/${file}`);
  };
  await make(drawing, ['32x32.png', '128x128.png', '128x128@2x.png', 'icon.png', 'icon.ico']);
  await make(TILE, ['icon.icns']);
  writeFileSync('out/icon-mac.png', readFileSync(join(table, 'big.png')));
  rmSync(table, { recursive: true });
  if (problems.length) console.log(problems.join('\n'));
} finally {
  await close();
}
