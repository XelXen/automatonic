import '@fontsource/caprasimo/index.css';
import '@fontsource-variable/bricolage-grotesque/index.css';
import { render } from 'preact';
import { accompany } from './audio/accompany';
import { COOKBOOK } from './game/cookbook';
import { Game } from './game/game';
import { listen } from './game/input';
import { rememberSettings } from './game/settings';
import { App } from './ui/App';

const game = new Game(document.querySelector<HTMLCanvasElement>('#drop')!);
// For the screenshot and smoke scripts, and for the curious.
Object.assign(window, { automatonic: game });

rememberSettings();
await game.start();
render(<App game={game} />, document.querySelector('#app')!);
listen(game);
accompany(game);

await game.begin(COOKBOOK[0]!);
