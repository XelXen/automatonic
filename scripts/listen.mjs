// Records what the drop plays, for people who want to listen without playing, and for
// those who can only look at music:
//
//   npm run listen -- out/music seed=4 skip=6000
//
// Writes a .wav and a picture of it (time to the right, pitch upwards, in octaves),
// and prints how loud it was. Three parts of nine seconds: the whole drop, one creature
// from close by, and time-lapse.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { openGame } from './browser.mjs';

const [name = 'out/music', ...rest] = process.argv.slice(2);
const options = Object.fromEntries(rest.map((pair) => pair.split('=')));
const PART = 9000;

const { page, problems, until, close } = await openGame({ width: 1280, height: 800 });
try {
  await until(() => window.automatonic?.snapshot);
  await page.evaluate(
    async ({ seed, skip }) => {
      const game = window.automatonic;
      const state = await import('/src/game/state.ts');
      window.scene = { game, state };
      state.tour.value = false;
      game.create({ seed, inks: {} });
      for (let i = 0; i < 6; i++) {
        game.sim.send({ type: 'skip', ticks: Math.round(skip / 6) });
        await new Promise((done) => setTimeout(done, 300));
      }
      // Whatever goes to the speakers goes to the tape as well.
      const { connect } = AudioNode.prototype;
      AudioNode.prototype.connect = function (to, ...rest) {
        if (to === this.context.destination) {
          const tap = this.context.createMediaStreamDestination();
          connect.call(this, tap);
          const recorder = new MediaRecorder(tap.stream, { audioBitsPerSecond: 256_000 });
          const pieces = [];
          recorder.ondataavailable = (event) => pieces.push(event.data);
          recorder.start();
          window.tape = { recorder, pieces, context: this.context };
        }
        return connect.call(this, to, ...rest);
      };
    },
    { seed: Number(options.seed ?? 4), skip: Number(options.skip ?? 6000) },
  );
  await page.mouse.click(640, 790);
  await page.waitForTimeout(PART);
  await page.evaluate(() => {
    const { game, state } = window.scene;
    game.meetSpecies(state.living.value.find((s) => s.diet !== 'light')?.id);
  });
  await page.waitForTimeout(PART);
  await page.evaluate(() => {
    const { game } = window.scene;
    game.showAll();
    game.setSpeed(16);
  });
  await page.waitForTimeout(PART);

  const { wav, picture, seconds } = await page.evaluate(async () => {
    const { recorder, pieces, context } = window.tape;
    await new Promise((done) => {
      recorder.onstop = done;
      recorder.stop();
    });
    const sound = await context.decodeAudioData(await new Blob(pieces).arrayBuffer());
    const [left, right] = [sound.getChannelData(0), sound.getChannelData(1)];
    const rate = sound.sampleRate;

    const seconds = [];
    for (let at = 0; at + rate <= left.length; at += rate) {
      let [sum, peak] = [0, 0];
      for (let i = at; i < at + rate; i++) {
        sum += left[i] ** 2 + right[i] ** 2;
        peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
      }
      seconds.push([10 * Math.log10(sum / rate / 2 + 1e-9), 20 * Math.log10(peak + 1e-9)]);
    }

    const samples = new Int16Array(44 / 2 + left.length * 2);
    const head = new DataView(samples.buffer);
    const text = (at, word) => {
      for (let i = 0; i < word.length; i++) head.setUint8(at + i, word.charCodeAt(i));
    };
    text(0, 'RIFF');
    head.setUint32(4, 36 + left.length * 4, true);
    text(8, 'WAVEfmt ');
    head.setUint32(16, 16, true);
    head.setUint16(20, 1, true);
    head.setUint16(22, 2, true);
    head.setUint32(24, rate, true);
    head.setUint32(28, rate * 4, true);
    head.setUint16(32, 4, true);
    head.setUint16(34, 16, true);
    text(36, 'data');
    head.setUint32(40, left.length * 4, true);
    for (let i = 0; i < left.length; i++) {
      samples[22 + i * 2] = Math.max(-1, Math.min(1, left[i])) * 32767;
      samples[23 + i * 2] = Math.max(-1, Math.min(1, right[i])) * 32767;
    }

    const [width, height, size] = [1500, 640, 8192];
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const paint = canvas.getContext('2d');
    const image = paint.createImageData(width, height);
    const [re, im] = [new Float64Array(size), new Float64Array(size)];
    for (let x = 0; x < width; x++) {
      const at = Math.floor((x / width) * (left.length - size));
      for (let i = 0; i < size; i++) {
        const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size);
        re[i] = (left[at + i] + right[at + i]) * 0.5 * window;
        im[i] = 0;
      }
      fourier(re, im);
      for (let y = 0; y < height; y++) {
        const frequency = 40 * 2 ** ((1 - y / height) * 8.6);
        const bin = Math.round((frequency / rate) * size);
        const level = 10 * Math.log10((re[bin] ** 2 + im[bin] ** 2) / size + 1e-12);
        const bright = Math.max(0, Math.min(1, (level + 62) / 62)) ** 1.3 * 255;
        image.data.set([bright, bright * 0.85, 60 + bright * 0.6, 255], (y * width + x) * 4);
      }
    }
    paint.putImageData(image, 0, 0);
    paint.fillStyle = '#fff8';
    for (let octave = 1; octave < 9; octave++) {
      paint.fillRect(0, height * (1 - octave / 8.6), 12, 1);
      paint.fillText(`${40 * 2 ** octave} Hz`, 15, height * (1 - octave / 8.6) + 3);
    }
    const base64 = async (data) => {
      const reader = new FileReader();
      await new Promise((done) => {
        reader.onload = done;
        reader.readAsDataURL(new Blob([data]));
      });
      return reader.result.split(',')[1];
    };
    return {
      wav: await base64(samples),
      picture: canvas.toDataURL().split(',')[1],
      seconds,
    };

    function fourier(re, im) {
      const n = re.length;
      for (let i = 1, j = 0; i < n; i++) {
        let bit = n >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) {
          [re[i], re[j]] = [re[j], re[i]];
          [im[i], im[j]] = [im[j], im[i]];
        }
      }
      for (let length = 2; length <= n; length <<= 1) {
        const angle = (-2 * Math.PI) / length;
        for (let i = 0; i < n; i += length) {
          for (let k = 0; k < length / 2; k++) {
            const [c, s] = [Math.cos(angle * k), Math.sin(angle * k)];
            const [a, b] = [i + k, i + k + length / 2];
            const [x, y] = [re[b] * c - im[b] * s, re[b] * s + im[b] * c];
            [re[b], im[b]] = [re[a] - x, im[a] - y];
            [re[a], im[a]] = [re[a] + x, im[a] + y];
          }
        }
      }
    }
  });
  mkdirSync(dirname(name), { recursive: true });
  writeFileSync(`${name}.wav`, Buffer.from(wav, 'base64'));
  writeFileSync(`${name}.png`, Buffer.from(picture, 'base64'));
  console.log('second: loudness, peak (dB)');
  console.log(seconds.map(([l, p], i) => `${i}: ${l.toFixed(0)},${p.toFixed(0)}`).join('  '));
} catch (error) {
  console.error(String(error));
  process.exitCode = 1;
} finally {
  for (const problem of problems.slice(0, 12)) console.error('page:', problem);
  await close();
}
