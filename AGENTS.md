# Working on Automatonic

For whoever works on this next, human or not: how it is built, which promises it keeps, and
how to change it without breaking them.

- _Why_ things are the way they are: [docs/adr](docs/adr/README.md)
- What it should feel like, and what the words mean: [docs/DESIGN.md](docs/DESIGN.md)
- The numbers that keep the food web alive: [docs/BALANCE.md](docs/BALANCE.md)

Keep this file true. When you change a command, move a folder or learn something the hard
way, change it here in the same commit.

## In short

A zero-player game: a drop of water full of creatures that eat, hunt, breed and evolve by
themselves. Players only mix the inks that decide what the world is like.

The world is a deterministic simulation in Rust without dependencies. The game runs it as
WebAssembly in a worker; the lab runs the same code natively for experiments. The page asks
the worker for frames, hands them to its own WebGL 2 painter, and lays a small Preact
interface on top. There is no server and no network traffic: `dist/` is plain files. The
desktop app is that same page in a window of its own, made with Tauri.

## Getting started

You need Node 22 or newer and Rust from [rustup.rs](https://rustup.rs) (rustup reads
`rust-toolchain.toml` and gets the rest by itself). Tools that look at the game open the
Chrome or Edge that is installed. The desktop app also needs
[what Tauri needs](https://tauri.app/start/prerequisites/): on Windows the C++ build tools, on
Linux WebKitGTK.

```sh
npm install
npm run dev       # builds the core, then http://localhost:5317
npm run wasm      # rebuilds the core after a change in crates/
npm run build     # the finished game, in dist/
npm run preview   # serves dist/ at http://localhost:5318
npm run app       # the desktop app, showing the page from `dev`
npm run app:build # its installer for this system, in out/app
cargo lab         # lists the experiments
```

## Map

```
crates/sim            the world. Deterministic, no dependencies
  src/world.rs          all state, and the order of things in a tick. Start reading here
  src/systems/          what happens in a tick: sense, swim, feed, live
  src/inks.rs           every rule that players can change, and what its level means
  src/tuning.rs         every number that they cannot change
  src/parts.rs          the sixteen body parts
  src/genome.rs         genes, mutation, and how a body grows from them
  src/brain.rs          senses, actions, and the instincts everybody starts with
  src/founders.rs       the twelve body plans that life starts from
  src/species.rs        who belongs together, and what they live on
  src/arena.rs          the water: shore, light, currents, nutrients, smells
  src/publish.rs        packs the world into arrays for the graphics card
  src/save.rs           the whole world as bytes, and back
crates/sim-wasm       a thin C interface around it, for the browser
crates/lab            experiments without a picture
crates/app            the desktop app
  src/main.rs           the window: opens, comes forward, and waits for the last save
  src/shell.js          what the page gets to know about it, as `window.shell`
  src/check.rs          `--check`: the app proves that it works
  tauri.conf.json       everything about windows, rights and installers

src/sim               worker, frames, and schema.ts, which is generated
src/render            the painter: WebGL 2, shaders, camera, pigments
src/game              recipes, names, chronicle, saves, camera operator, input
  shell.ts              where the game is: in a tab, in the app, or a guest
src/audio             the music, which is the census
src/ui                shelf, vials, cards, sheets, sketchbook
scripts               tools that look at the game, listen to it, and time it
tests                 tests of the web side
public                recipe pictures (`npm run thumbs`), icon, credits
.github/workflows     checks for every push, releases for every tag
```

Every file starts with a sentence that says what it is for.

### What happens in a frame

1. `simulation.ts` starts to play a frame and asks the worker for the next one. One frame
   is always in reserve.
2. `worker.ts` calls the core once per tick, then `publish()`: everything the painter needs
   in flat arrays, with positions at the beginning and at the end of the step.
3. `game.ts` hands them to `painter.ts`, which uploads them as they are. The vertex shader
   glides between the two positions. No code on the page ever loops over all creatures.
4. Whatever people read goes from `src/game` into the signals of `state.ts`. Components
   show signals, and call methods of `Game` when somebody clicks.

`window.automatonic` is the running `Game`, for tools and for poking around.

## Promises

Break one of these only on purpose, with a new decision record.

- **The same recipe replays the same history everywhere** ([0002](docs/adr/0002-determinism.md)).
  In `crates/sim`, use `math.rs` instead of `f32::sin` and the like, all chance comes from
  `world.rng`, and nothing depends on clocks, threads or the order of a hash map.
- **Energy is booked, not invented.** Whoever takes energy out of the world or brings some
  in writes it into the `ledger`. A test adds it all up.
- **Players see levels, never numbers** ([0003](docs/adr/0003-inks.md)). Only `inks.rs` turns
  a level into physics, and every combination of levels has to be survivable for the code,
  if not for the creatures.
- **Ink keys are for ever.** They are in every link and in every save.
- **`src/sim/schema.ts` is generated.** Run `cargo lab schema` after changing inks, parts,
  founders, senses, events, or the layout of anything that is published.
- **Old saves are refused, not misread.** Raise `VERSION` in `save.rs` when the world has
  other fields, and `FORMAT` in `drops.ts` when the books about it do. The game then starts
  again from the recipe.
- **Shape is the job, colour is the family** ([0009](docs/adr/0009-shape-and-colour.md)). Parts
  can be told apart by their outline alone.
- **The interface only talks to `state.ts` and `Game`** ([0013](docs/adr/0013-signals.md)).
- **The page never hears about Tauri** ([0018](docs/adr/0018-desktop-app.md)). It has to run
  everywhere, and asks `src/game/shell.ts` where it is.
- **Nothing leaves the machine.** No requests, no statistics, no fonts from elsewhere, no
  updater in the app. The finished game does not even say in whose folder it was built.
- **Hardly any dependencies.** The core has none, the page has Preact, its signals and two
  fonts. If you add one, add its licence to `public/credits.txt`. Only `crates/app` stands on
  many more, and `scripts/licences.mjs` collects what they ask for.

And a matter of taste: the game speaks in short, plain, slightly dry sentences. "Hurt, and
getting out of here", not "Fleeing (HP 34 %)".

## Before you commit

| Command                                                            | When                                                                           | Takes     |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------ | --------- |
| `npm run check`                                                    | always: formatting, lint, types                                                | 3 s       |
| `npm test`                                                         | always                                                                         | 10 s      |
| `cargo test`                                                       | something in `crates/` changed                                                 | 20 s      |
| `cargo clippy --all-targets`                                       | something in `crates/` changed                                                 | 10 s      |
| `cargo fmt`                                                        | something in `crates/` changed                                                 | 1 s       |
| `npm run smoke`                                                    | people will play this version                                                  | 40 s      |
| `npm run ui -- out/ui size=390x844`                                | the interface changed. Look at the pictures, also in `844x390` and `1600x1000` | 30 s      |
| `npm run stills -- before`, later `npm run stills -- after before` | a shader changed, and the picture should not                                   | 12 s each |
| `npm run speed`                                                    | the painter or the core changed                                                | 1 minute  |
| `cargo lab survey 40 11`                                           | a rule or a number changed                                                     | 1 minute  |
| `npm run app:build`, then the next three                           | something in `crates/app` or `src/game/shell.ts` changed                       | 2 minutes |
| `npm run app:check`                                                | the app was built. Look at the picture, too                                    | 15 s      |
| `cargo clippy -p automatonic-app --all-targets`                    | the app was built                                                              | 20 s      |
| `cargo test -p automatonic-app`                                    | the app was built                                                              | 20 s      |

`npm run fix` repairs most of what `check` complains about. CI runs the first five and the
build, and it builds, installs and checks the app on Windows, macOS and Linux.

## Common changes

### Adding an ink

An ink is a rule of the world with a level from 0 to 1.

1. `crates/sim/src/inks.rs`: a line in the `inks!` table (name, key, usual level, one
   sentence), a field in `Rules`, and in `Rules::new` the curve that turns the level into
   physics. Make the whole range useful.
2. Use the field in the system that it is about: `self.rules.…`.
3. `crates/sim/src/save.rs`: raise `VERSION`, and correct the assertion at the end. (The
   compiler has been complaining about it since step 1.)
4. `cargo lab schema`. From here on, `npm run check` tells what is missing.
5. `src/ui/inks.ts`: a label and five words in `INK_FACES`, and its place in `JARS`.
6. `src/ui/icons.tsx`: a drawing in `glyphs`. `npm test` fails until every ink has one and
   stands in exactly one jar.
7. If the ends of the range kill everybody, add limits to `BEARABLE` in
   `src/game/cookbook.ts`, so that "Surprise me" keeps away from them.

When the usual level means "none of it", worlds must stay as they were: `cargo lab hash`
prints the same number before and after. Otherwise treat it like a change of numbers, see
below. Then find out what it does: `cargo lab survey 16 10 yourink=1`.

### Adding a body part

1. `crates/sim/src/parts.rs`: `Part`, `ALL`, `SPECS` and `PART_COUNT`.
2. Its ink, steps 1 and 3 above. In the table of inks, the parts stand in the order of
   `Part`. It needs no curve, no words and no drawing of its own.
3. `crates/sim/src/world.rs`: a field in `Form` if the body has to know how much of it there
   is. `reform` in `systems/live.rs` adds it up, and `save.rs` lists the fields. The
   compiler insists on both.
4. Let it do something in the system that it is about.
5. If somebody can live on it, say so in `Species::livelihood` (`species.rs`), because names
   are given before the first meal.
6. `cargo lab schema`, then `src/game/parts.ts`: its words, and where it goes on a body.
7. `src/render/extents.ts`: how far its drawing reaches, and how much of it is covered by
   skin. `shaders/creature.frag`: a function that paints it, and a `case` in `main`.
8. `src/game/names.ts`: adjectives for species that have a lot of it. Optional, but fun.
9. `npm run sheet` paints every body plan and some of their descendants. A part has to be
   recognisable at a size of twenty pixels.

### Adding a founder

`crates/sim/src/founders.rs` has the body plans: the enum, the table, the genome. Then
`cargo lab schema`, and a name in `FOUNDER_NAMES` (`src/ui/Sketchbook.tsx`).
`cargo lab trial 8 4 yourfounder` tells whether it can make a living in worlds that are
already settled.

### Adding a recipe

`src/game/cookbook.ts`. Try seeds with `npm run taste -- 3 11 only="Your Recipe"`, then look
at the best one in the game. It needs a picture: a line in `SHOTS` of `scripts/thumbs.mjs`,
then `npm run thumbs -- "Your Recipe"`.

### Changing numbers

Read [docs/BALANCE.md](docs/BALANCE.md) first; most of what you are about to try has been
tried. Run `cargo lab survey 40 11` before and after, and `cargo lab survey 8 26` for what
happens later. Every change of the core changes the history of every recipe, so taste the
whole cookbook again (`npm run taste -- 3 11`), and paint new pictures if a seed changes.

### Changing the picture

`npm run stills` proves that nothing has changed, and `npm run shot` shows a certain moment
when something should have. `npm run speed -- size=2560x1600` prints what a frame costs, and
with `passes=1` what each shader does. Numbers to beat, on the integrated graphics of an
i9-14900HX (Intel UHD), in milliseconds per frame at 2560 × 1600:

| World                       | The whole drop | Closer | Close | Pixel look | One tick |
| --------------------------- | -------------- | ------ | ----- | ---------- | -------- |
| First Drop, 660 creatures   | 10             | 17     | 21    | 6          | 0.7      |
| The Meadow, 1,900 creatures | 15             | 22     | 21    | 7          | 2.6      |

### Changing the interface

There are three layouts ([0017](docs/adr/0017-layouts.md)): `layout` in `state.ts` and the
style sheets use the same two media queries, so change both. Whatever opens on the desk tells
the camera how much room is left (`setInsets` in `App.tsx`).

Phones have notches, and `.app` ends where they begin. So measure with `--wide` and `--high`
from `base.css` instead of `100vw` and `100dvh`, and look at the result with
`npm run ui -- out/ui size=393x852 ratio=2 notch=59,0,34,0`.

### Changing the desktop app

What only the app can do goes through four steps: a command in `crates/app/src`, its name in
`generate_handler!` in `main.rs`, a function in `shell.js`, and a line in `Shell` in
`src/game/shell.ts`. The page asks `if (shell)`, and has something else to offer if not.

`npm run app` reloads the page as you save, and rebuilds the shell when Rust files change. The
rights of the page stand in the content security policy in `tauri.conf.json`; they are as few
as possible. `npm run icons` makes all icons out of `crates/app/icons/icon.svg`, and the
pictures in the installer.

### Making a release

A tag makes a release ([0019](docs/adr/0019-releases.md)). On `main`, when CI is green:

1. Add what is new to `CHANGELOG.md`, for players, under `## 1.1.0 (date)`, and commit it.
2. `npm version 1.1.0 -m "chore: version %s"` changes `package.json`, commits and tags.
3. `git push --follow-tags`. A quarter of an hour later the release is there.

If a job fails, nothing has been published. Mend it, and use the next number.

## Looking at it

| Command                                                    | Makes                                          |
| ---------------------------------------------------------- | ---------------------------------------------- |
| `npm run shot -- out/x.png seed=6 skip=9000 views=1,4@jaw` | a picture of a moment: zoom, `@` place or part |
| `npm run ui -- out/ui recipe="Deep Winter" only=card`      | pictures of the interface                      |
| `npm run sheet`                                            | every body plan, in `out/sheet.png`            |
| `npm run listen`                                           | the music as `.wav`, and a picture of it       |
| `npm run taste -- 3 11`                                    | how every recipe turns out                     |
| `npm run thumbs`                                           | the pictures in the recipe book                |
| `npm run postcards`                                        | the pictures in the README                     |
| `npm run icons`                                            | the icons of the app, and its installer        |
| `cargo lab watch 6 20 night=1`                             | one world, minute by minute                    |
| `cargo lab fates 6 12`                                     | who dies of what                               |
| `cargo lab bench`                                          | ticks per second, and where the time goes      |

Every script explains itself in its first lines. A day has 4,500 ticks and starts at noon;
9,000 is noon again, 11,250 is midnight. A year has 14,400.

## Good to know

- On Windows a running `lab.exe` cannot be replaced, and neither can a running app. Let
  experiments finish before you change the core.
- On Windows, tools for browsers can drive the finished app. Start it with
  `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9333`, and with a new folder in
  `WEBVIEW2_USER_DATA_FOLDER` if it should not touch your drop.
- Browsers slow down pages that nobody can see. Never judge speed or smoothness in one.
- Most laptops run browsers on the integrated graphics chip. It gets several times slower
  when one draw call mixes opaque pixels with others, which is why shaders end in
  `almost()` ([0016](docs/adr/0016-pixels.md)).
- The worker and the page share one `tsconfig.json` with both sets of types, so write
  `window.addEventListener`, not just `addEventListener`.
- After a few seconds without input the interface steps back, and the first touch only wakes
  it. In a test, move the mouse before you click.
- A species gets its name when it is first seen, before anybody of it has eaten.
- The game may be a guest in somebody else's page (itch.io, claude.ai). Then the address is
  not its own, and it may not store anything, save files or fill the screen. One player of
  the smoke test is such a guest.
- Worlds need time to show whether a number was right. What looks fine after ten minutes may
  be a carpet of mushrooms after thirty.

## Git

- Small commits that work, with conventional messages: `feat(sim): …`, `fix(ui): …`,
  `perf(render): …`, `docs: …`. The body says why, not what.
- A choice that would surprise somebody gets a record in `docs/adr`.
- Commits are signed. If nobody answers the passphrase prompt for a few minutes, the owner
  is away, and wants the commit unsigned rather than not at all (`--no-gpg-sign`). Say
  afterwards which ones were not signed.
- Pictures and recordings go to `out/`, which git ignores.

## Where things stand

It is complete and playable. What has not been done:

- People have only played it on Windows, in Chromium and in the app. On macOS and Linux nobody
  but `--check` has seen the app. Firefox, Safari and real phones should work, but nobody has
  tried.
- The app is not signed with a certificate, so Windows and macOS warn about it
  ([0019](docs/adr/0019-releases.md)).
- The music was composed by looking at its loudness and its spectrum. Somebody with ears
  should have a say.
- Creatures from the sketchbook stay in their jar. A link like those for recipes would let
  people send them to each other.
- Saves of an older version cannot be converted ([0012](docs/adr/0012-recipes-and-drops.md)).
- Brains evolve, but not far. After forty minutes they are a little better than the instincts,
  and after a hundred no better than that ([docs/BALANCE.md](docs/BALANCE.md)). Whoever changes
  that makes a better game.
