/** The card of the creature that was clicked: who it is, and what goes on in it. */
import './specimen.css';
import { useEffect, useRef } from 'preact/hooks';
import { type Creature, DIET_WORDS, instincts, mood } from '../game/creature';
import { cargo, gone, selected, tool, watched } from '../game/state';
import { css } from '../render/palette';
import { IconButton } from './Button';
import { drawBrain } from './brain';
import { useGame } from './context';
import { Icon } from './icons';
import { Portrait } from './Portrait';

export function Specimen() {
  const game = useGame();
  const creature = watched.value;
  if (!selected.value || !creature || creature.id !== selected.value) return null;
  const species = game.book.all.get(creature.species);
  const name = species?.name ?? 'Newcomer';
  const hue = species?.hue ?? 0.6;
  const habits = instincts(creature.genome);
  return (
    <aside
      class="specimen card"
      aria-label={name}
      data-gone={gone.value}
      style={{
        '--light': css(hue, 'light'),
        '--base': css(hue, 'base'),
        '--deep': css(hue, 'deep'),
      }}
    >
      <IconButton
        icon="close"
        label="Close"
        hotkey="esc"
        tip="left"
        class="plain"
        onClick={() => game.follow(0)}
      />
      <div class="sitter">
        <Portrait
          of={creature.id}
          paint={(pixels) => game.portraits.ofGenome(creature.genome.slice(), pixels)}
          size={190}
        />
      </div>
      <h2>{name}</h2>
      <p class="trade">{DIET_WORDS[creature.diet].does}</p>
      <p class="mood">{gone.value ? 'It is gone.' : mood(creature)}</p>

      <dl class="bars">
        <Bar label="Energy" value={creature.energy / Math.max(creature.capacity, 0.1)} />
        <Bar label="Age" value={creature.age / Math.max(creature.lifespan, 1)} />
        {creature.poison > 0.02 && <Bar label="Poison" value={creature.poison / 1.5} />}
      </dl>
      <p class="deeds">{deeds(creature)}</p>

      {habits.length > 0 && (
        <p class="habits">
          This one <b>{list(habits)}</b>.
        </p>
      )}
      <Brain creature={creature} />

      <footer>
        <button
          type="button"
          class="text-button"
          onClick={() => game.openSketch(creature.genome.slice(), name)}
        >
          <Icon name="sketch" size={18} /> Redraw
        </button>
        <button
          type="button"
          class="text-button"
          onClick={() => game.keepInJar(creature.genome.slice(), name)}
        >
          <Icon name="jar" size={18} /> Keep
        </button>
        <button
          type="button"
          class="text-button"
          onClick={() => {
            cargo.value = { genome: creature.genome.slice(), name };
            tool.value = 'release';
          }}
        >
          <Icon name="release" size={18} /> Copy
        </button>
      </footer>
    </aside>
  );
}

function Bar({ label, value }: { label: string; value: number }) {
  const share = Math.min(1, Math.max(0, value));
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <span style={{ transform: `scaleX(${share})` }} />
      </dd>
    </div>
  );
}

function deeds({ kids, kills, generation }: Creature) {
  const facts = [
    generation === 0 ? 'Came from outside' : `${ordinal(generation)} generation`,
    kids === 0 ? 'no children yet' : kids === 1 ? 'one child' : `${kids} children`,
  ];
  if (kills > 0) facts.push(kills === 1 ? 'one kill' : `${kills} kills`);
  return facts.join(', ');
}

function ordinal(n: number) {
  const teen = n % 100 > 10 && n % 100 < 14;
  return `${n}${(!teen && ['th', 'st', 'nd', 'rd'][n % 10]) || 'th'}`;
}

function list(words: string[]) {
  if (words.length < 2) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}

/** Signals running from what it senses to what it does, as they happen. */
function Brain({ creature }: { creature: Creature }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    drawBrain(ref.current!, creature);
  }, [creature]);
  return (
    <figure class="brain">
      <canvas ref={ref} />
      <figcaption>
        <span>feels</span>
        <span>does</span>
      </figcaption>
    </figure>
  );
}
