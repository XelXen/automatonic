import './paper.css';
import { highlighted, living, population } from '../game/state';
import { css } from '../render/palette';
import { useGame } from './context';
import { Portrait } from './Portrait';

const ROW = 46;
const SHOWN = 8;

/** Who lives here: the most common species, with the most common on top. */
export function Census() {
  const game = useGame();
  const top = living.value.slice(0, SHOWN);
  const most = top[0]?.count ?? 1;
  // Rows keep their place in the document and only move on the screen, so that they
  // can glide past each other.
  const rows = top.map((species, place) => ({ species, place }));
  rows.sort((a, b) => a.species.id - b.species.id);
  return (
    <nav class="census" aria-label="Species">
      <p class="tally">
        <b>{population.value}</b> creatures, <b>{living.value.length}</b> species
      </p>
      <div style={{ height: `${top.length * ROW}px` }}>
        {rows.map(({ species, place }) => (
          <button
            key={species.id}
            type="button"
            class="row"
            style={{
              transform: `translateY(${place * ROW}px)`,
              '--share': species.count / most,
              '--wash': css(species.hue, 'base'),
            }}
            onClick={() => game.meetSpecies(species.id)}
            onPointerEnter={() => {
              highlighted.value = species.id;
            }}
            onPointerLeave={() => {
              if (highlighted.value === species.id) highlighted.value = 0;
            }}
            onFocus={() => {
              highlighted.value = species.id;
            }}
            onBlur={() => {
              highlighted.value = 0;
            }}
          >
            <Portrait
              of={species.id}
              paint={(pixels) => game.portraits.ofSpecies(species.id, pixels)}
              size={42}
            />
            <span class="stroke" />
            <span class="name">{species.name}</span>
            <span class="count">{species.count}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
