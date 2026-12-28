import { COOKBOOK, type Dish, surprise } from '../game/cookbook';
import { inksOf } from '../game/recipe';
import { levels, panel, recipeName } from '../game/state';
import type { InkKey } from '../sim/schema';
import { useGame } from './context';
import { Icon } from './icons';
import { INK_FACES, wordFor } from './inks';
import { Sheet } from './Sheet';

const slug = (name: string) => name.toLowerCase().replaceAll(' ', '-');

/** Worlds to begin with. */
export function Recipes() {
  const game = useGame();
  const begin = (dish: Dish) => {
    game.create(dish, dish.name);
    panel.value = null;
  };
  return (
    <Sheet title="Recipes" class="recipes">
      <ul class="dishes">
        {COOKBOOK.map((dish) => (
          <li key={dish.name}>
            <button
              type="button"
              aria-current={recipeName.value === dish.name}
              onClick={() => begin(dish)}
            >
              <img
                src={`recipes/${slug(dish.name)}.webp`}
                alt=""
                loading="lazy"
                width="320"
                height="200"
              />
              <b>{dish.name}</b>
              <span>{dish.line}</span>
            </button>
          </li>
        ))}
      </ul>
      <footer>
        <p>{describe()}</p>
        <button
          type="button"
          class="text-button"
          onClick={() => {
            game.newDrop();
            panel.value = null;
          }}
        >
          <Icon name="reset" size={19} /> Same recipe, new luck
        </button>
        <button
          type="button"
          class="text-button main"
          onClick={() => {
            game.create(surprise(), 'Surprise');
            panel.value = null;
          }}
        >
          <Icon name="dice" size={20} /> Surprise me
        </button>
      </footer>
    </Sheet>
  );
}

/** What is special about the drop on the table. */
function describe() {
  const changes = Object.entries(inksOf(levels.value)) as [InkKey, number][];
  if (changes.length === 0) return 'Every ink is at its usual level.';
  const words = changes.slice(0, 5).map(([key, level]) => {
    return `${INK_FACES[key].label.toLowerCase()} ${wordFor(key, level)}`;
  });
  const more = changes.length > 5 ? `, and ${changes.length - 5} more` : '';
  return `On your table: ${words.join(', ')}${more}.`;
}
