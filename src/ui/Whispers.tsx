import './paper.css';
import { caption, chronicle, heard, living, selected, tour, welcome } from '../game/state';
import { css } from '../render/palette';
import { useGame } from './context';

const LINES = 4;

/** The latest lines of the chronicle. They write themselves on the paper and fade. */
export function Whispers() {
  const game = useGame();
  const fresh = chronicle.value.filter((entry) => entry.id > heard.value).slice(-LINES);
  return (
    <ol class="whispers" aria-live="polite" aria-label="What just happened">
      {fresh.map(({ id, text, species }) => (
        <li
          key={id}
          style={{ '--dot': species ? css(game.book.hueOf(species), 'base') : 'transparent' }}
        >
          {text}
        </li>
      ))}
    </ol>
  );
}

/** During the tour: whom we are looking at, and what they are up to. */
export function Caption() {
  const game = useGame();
  const { value } = caption;
  if (!tour.value || welcome.value || !value || selected.value) return null;
  if (living.value.length === 0) return null;
  const species = game.book.all.get(value.species);
  if (!species) return null;
  return (
    <p class="caption" key={species.id}>
      <b>{species.name}</b>
      <span>{value.text}</span>
    </p>
  );
}
