import { Game } from './game/game';

const canvas = document.querySelector<HTMLCanvasElement>('#drop')!;
const game = new Game(canvas);
Object.assign(window, { automatonic: game });

await game.start();
game.create({ seed: 4, inks: {} });
game.camera.fit();
game.camera.jump();
