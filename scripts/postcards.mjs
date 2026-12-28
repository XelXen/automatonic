// Takes the pictures in the README again: npm run postcards
import { spawn } from 'node:child_process';

const FOLDER = 'docs/pictures';
const LONG_NIGHT = 'seed=23 night=100 sun=40 lamp=95 eye=70 plankton=70 blooms=70';
const MEADOW = 'seed=1011 sun=70 sunSize=70 richness=70 jaw=10 night=20 mouth=75 grip=10 root=10';

const CARDS = [
  `ui ${FOLDER} type=webp only=table,sketch seed=6 skip=9000`,
  `shot ${FOLDER}/noon.webp seed=6 skip=9000 views=7@shell`,
  `shot ${FOLDER}/midnight.webp ${LONG_NIGHT} skip=15750 views=5@lamp`,
  `shot ${FOLDER}/pixels.webp ${MEADOW} skip=13500 style=pixel views=3`,
];

for (const card of CARDS) {
  const [tool, ...rest] = card.split(' ');
  const camera = spawn(process.execPath, [`scripts/${tool}.mjs`, ...rest], { stdio: 'inherit' });
  camera.on('exit', (code) => {
    process.exitCode ||= code;
  });
}
