import './paper.css';
import { bareHeart } from '../game/portraits';
import { type Panel, panel, sound, style, tour } from '../game/state';
import { IconButton } from './Button';
import { useGame } from './context';

const toggle = (name: Panel) => {
  panel.value = panel.value === name ? null : name;
};

/** Everything that is not about this very moment, in the upper right corner. */
export function Menu() {
  const game = useGame();
  return (
    <div class="menu" role="toolbar" aria-label="Menu">
      <IconButton icon="recipes" label="Recipes" tip="below" onClick={() => toggle('recipes')} />
      <IconButton
        icon="sketch"
        label="Draw a creature"
        tip="below"
        onClick={() => game.openSketch(bareHeart(game.core), 'Newcomer')}
      />
      <IconButton
        icon="story"
        label="The story so far"
        tip="below"
        onClick={() => toggle('story')}
      />
      <span class="gap" />
      <IconButton
        icon="tour"
        label="Guided tour"
        hotkey="T"
        tip="below"
        pressed={tour.value}
        onClick={() => {
          tour.value = !tour.value;
        }}
      />
      <IconButton
        icon={style.value === 'pixel' ? 'pixels' : 'brush'}
        label={style.value === 'pixel' ? 'Paint it' : 'Pixels, please'}
        hotkey="P"
        tip="below"
        onClick={() => {
          style.value = style.value === 'pixel' ? 'painted' : 'pixel';
        }}
      />
      <IconButton
        icon={sound.value ? 'sound' : 'silence'}
        label={sound.value ? 'Silence' : 'Music'}
        hotkey="M"
        tip="below"
        onClick={() => {
          sound.value = !sound.value;
        }}
      />
      <IconButton icon="share" label="Share" tip="below" onClick={() => toggle('share')} />
      <IconButton icon="help" label="How this works" tip="left" onClick={() => toggle('about')} />
    </div>
  );
}
