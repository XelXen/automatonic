import '@fontsource/caprasimo/index.css';
import '@fontsource-variable/bricolage-grotesque/index.css';
import { render } from 'preact';
import { COOKBOOK } from './game/cookbook';
import { Game } from './game/game';
import { listen } from './game/input';
import { decode } from './game/recipe';
import { App } from './ui/App';

const game = new Game(document.querySelector<HTMLCanvasElement>('#drop')!);
// For the screenshot and smoke scripts, and for the curious.
Object.assign(window, { automatonic: game });

await game.start();
render(<App game={game} />, document.querySelector('#app')!);
listen(game);

if (!(await game.resume())) {
  const shared = decode(location.hash);
  const first = COOKBOOK[0]!;
  if (shared) game.create(shared);
  else game.create(first, first.name);
}
