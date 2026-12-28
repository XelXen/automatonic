# Automatonic

_A drop of water on a sheet of paper. Something wakes up inside it, and the water starts
painting itself._

![A round drop of water on paper, full of small flowers and swimming creatures, with a shelf of ink jars below it](docs/pictures/table.webp)

Automatonic is a game that plays itself. A drop of water fills with creatures that eat,
hunt, flee, breed and change, until there are species in it that nobody has ever drawn.
Nothing of it is scripted, and nobody is in charge. You decide what the world is like, and
see who can cope.

![Snails with green shells nibble large leaves while a red hunter bites into one of the shells](docs/pictures/noon.webp)

## What there is to do

- **Watch.** The camera finds whoever is up to something. Click somebody to meet them: what
  they are called, how they feel, what they are after.
- **Pour.** Forty-seven inks in five jars rule the world, from the brightness of the sun to
  the length of the nights, from how often teeth turn up to how long life lasts. There is
  one gesture for all of them: drag the liquid up for more, or down for less.
- **Draw.** Begin with a heart and snap parts on to it: leaves, mouths, jaws, tails, fins,
  eyes, feelers, pouches, shells, thorns, venom, lamps, volts, grips and roots. The
  sketchbook tells you what your creature will live on. Let it go, and find out whether it
  was right.
- **Listen.** The music is the census. Common species take turns, colour is the note, and
  you can hear who is taking over.
- **Share.** The address of the page is the recipe of the world. Whoever opens your link
  gets the same drop, and sees the same things happen in it, down to the last bite, until
  they interfere.

Fifteen recipes come with it, among them a night that hardly ends, a world of teeth, a dying
sun, and empty water that waits for your first creature. "Surprise me" has more.

| Midnight in the Long Night                                                                   | The same game in pixels                                     |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| ![Glowing blue swimmers with lamps in dark water, and two eels](docs/pictures/midnight.webp) | ![A crowded meadow in pixel art](docs/pictures/pixels.webp) |

![The sketchbook: a tray of parts on the left, a red spotted snapper in the middle, sliders for the picked part on the right](docs/pictures/sketch.webp)

## Playing it

You need [Node](https://nodejs.org) 22 or newer and [Rust](https://rustup.rs).

```sh
npm install
npm run dev
```

Then open <http://localhost:5317>. `npm run build` puts the finished game into `dist/`: plain
files that any web server can host, without any server of its own. Your drops are kept in
your browser and go nowhere.

| Key             |                       | Key             |                              |
| --------------- | --------------------- | --------------- | ---------------------------- |
| `space`         | pause                 | `P`             | pixels or paint              |
| `1` `2` `3` `4` | speed                 | `M`             | music                        |
| `T`             | guided tour           | `F`             | full screen                  |
| `0`             | the whole drop        | `H`             | hide everything but the drop |
| `N`             | same recipe, new luck | arrows, `+` `-` | look around                  |

## What is inside

- A simulation core in Rust without any dependencies. Bodies grow from genes, and are
  steered by small brains that see, smell and remember. Energy is booked, never invented.
  The same recipe gives the same history on every machine.
- The core runs as WebAssembly beside the page. An ordinary drop with 600 creatures takes
  it less than a millisecond per step, and there are thirty steps in a second. That leaves
  enough for time-lapse at about thirty times the speed.
- A painter made for this game, in WebGL 2. Creatures are drawn from formulas instead of
  pictures, so they stay sharp however close you come.
- An interface in Preact that keeps out of the way, on desks and on phones.

To change something, start with [AGENTS.md](AGENTS.md). [docs/DESIGN.md](docs/DESIGN.md) says
what it should feel like, [docs/BALANCE.md](docs/BALANCE.md) what keeps the food web alive,
and [docs/adr](docs/adr/README.md) why things are the way they are.

## Thanks

The idea of putting creatures together from specialised cells, and of watching them evolve
in a round dish, comes from the videos of
[AIvolutionStory](https://www.youtube.com/watch?v=MZu0ssxv8LM). The letters are
[Caprasimo](https://github.com/docrepair-fonts/caprasimo-fonts) and
[Bricolage Grotesque](https://github.com/ateliertriay/bricolage). Licences are in
[public/credits.txt](public/credits.txt).
