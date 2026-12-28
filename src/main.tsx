import '@fontsource/caprasimo/index.css';
import '@fontsource-variable/bricolage-grotesque/index.css';
import { render } from 'preact';
import { accompany } from './audio/accompany';
import { COOKBOOK } from './game/cookbook';
import * as drops from './game/drops';
import { Game } from './game/game';
import { readBody } from './game/genome';
import { listen } from './game/input';
import { rememberSettings } from './game/settings';
import * as state from './game/state';
import { App } from './ui/App';

const game = new Game(document.querySelector<HTMLCanvasElement>('#drop')!);
// For the smoke test and the curious.
Object.assign(window, { automatonic: game, workshop: { state, drops, readBody } });

rememberSettings();
await game.start();
render(<App game={game} />, document.querySelector('#app')!);
listen(game);
accompany(game);

await game.begin(COOKBOOK[0]!);
