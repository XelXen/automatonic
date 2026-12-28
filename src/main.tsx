import { Game } from './game/game';
import { INKS } from './sim/schema';

const canvas = document.querySelector<HTMLCanvasElement>('#drop')!;
const game = new Game(canvas);
Object.assign(window, { automatonic: game });

await game.start();
const levels = Float32Array.from(INKS, (ink) => ink.level);
game.create(4, levels);
game.camera.fit();
game.camera.jump();
