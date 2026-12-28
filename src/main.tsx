import '@fontsource/caprasimo/index.css';
import '@fontsource-variable/bricolage-grotesque/index.css';
import { render } from 'preact';
import { COOKBOOK } from './game/cookbook';
import { Game } from './game/game';
import { listen } from './game/input';
import { App } from './ui/App';

const game = new Game(document.querySelector<HTMLCanvasElement>('#drop')!);
// For the screenshot and smoke scripts, and for the curious.
Object.assign(window, { automatonic: game });

await game.start();
render(<App game={game} />, document.querySelector('#app')!);
listen(game);

await game.begin(COOKBOOK[0]!);
