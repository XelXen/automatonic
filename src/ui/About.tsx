import { version } from '../../package.json';
import { hidden, panel } from '../game/state';
import { Icon, type IconName } from './icons';
import { Sheet } from './Sheet';

const HOME = 'https://github.com/XelXen/automatonic';

const STEPS: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'look',
    title: 'Watch',
    text: 'Nobody plays this game. Everything in the drop eats, flees, breeds and changes by itself. Pick somebody to meet them.',
  },
  {
    icon: 'jar',
    title: 'Pour',
    text: 'Five jars of ink decide what the world is like. Open one, drag the liquid up or down, and see who can cope.',
  },
  {
    icon: 'sketch',
    title: 'Draw',
    text: 'Stick leaves, jaws, lamps and fins together until you like it. Then let it go, and find out whether it can live.',
  },
];

const KEYS: [string, string][] = [
  ['space', 'pause'],
  ['1 2 3 4', 'speed'],
  ['T', 'guided tour'],
  ['0', 'the whole drop'],
  ['N', 'same recipe, new luck'],
  ['P', 'pixels or paint'],
  ['M', 'music'],
  ['F', 'full screen'],
  ['H', 'hide everything but the drop'],
];

export function About() {
  return (
    <Sheet title="How this works" class="about">
      <ul class="steps">
        {STEPS.map(({ icon, title, text }) => (
          <li key={title}>
            <Icon name={icon} size={34} />
            <h3>{title}</h3>
            <p>{text}</p>
          </li>
        ))}
      </ul>
      <p class="legend">
        <b>Shape is the job, colour is the family.</b> Leaves make food from light, beaks nibble,
        teeth bite, tails push. Relatives share a colour, and drift apart as they change.
      </p>
      <dl class="keys">
        {KEYS.map(([key, does]) => (
          <div key={key}>
            <dt>
              {key.split(' ').map((k) => (
                <kbd key={k}>{k}</kbd>
              ))}
            </dt>
            <dd>{does}</dd>
          </div>
        ))}
      </dl>
      <footer>
        <button
          type="button"
          class="quiet"
          onClick={() => {
            panel.value = 'credits';
          }}
        >
          Credits
        </button>
        <a class="quiet" href={HOME} target="_blank" rel="noreferrer">
          Source
        </a>
        <a class="quiet" href={`${HOME}/releases`} target="_blank" rel="noreferrer">
          Version {version}
        </a>
        <button
          type="button"
          class="text-button"
          onClick={() => {
            panel.value = null;
            hidden.value = true;
          }}
        >
          <Icon name="overview" size={19} /> Just the drop, please
        </button>
      </footer>
    </Sheet>
  );
}
