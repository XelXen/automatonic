# Automatonic: design

> A drop of water on a sheet of paper. Something wakes up inside it, and the
> water starts painting itself.

Automatonic is a zero-player game. You mix a world from **inks**, and life does
the rest: it eats, hunts, flees, breeds, mutates and splits into species without
being told to. Nothing on screen is scripted.

## The three promises

1. **It plays itself.** Open it, touch nothing, and it is worth watching. The
   camera finds the interesting creatures, the chronicle says what happened, and
   the soundtrack is performed by the ecosystem.
2. **One gesture runs everything.** Every rule of the world is a vial of ink with
   a level. Drag it up for more, down for less, empty for none. There are no
   forms, no numbers to type and nothing to break.
3. **It is a painting.** Zoomed out, the drop looks like a living watercolour.
   Zoomed in, that painting turns out to be made of animals with faces.

## Vocabulary

| Word          | Meaning                                                              |
| ------------- | -------------------------------------------------------------------- |
| **Drop**      | The world. A body of water with an edge.                             |
| **Ink**       | One rule of the world, with a level from 0 to 100 %.                 |
| **Recipe**    | A named set of ink levels, plus a seed. Shareable as a short code.   |
| **Part**      | One cell of a body, with one job: leaf, mouth, jaw, tail, eye...     |
| **Heart**     | The part every creature has. Holds the brain, glows with its energy. |
| **Species**   | A lineage whose bodies are still recognisably alike.                 |
| **Chronicle** | The history of the drop, written as it happens.                      |

## What makes it different

The project takes its starting point from evolution-in-a-dish experiments, where
bodies are assembled from specialised cells and small neural networks steer them.
Automatonic changes four things.

- **Bodies are symmetrical by default.** A gene can be _paired_, which grows a
  mirrored twin. That one rule turns lumps into animals, and it stops the endless
  spinning that lopsided swimmers fall into.
- **Brains are born with instincts.** Founders start with weak reflexes such as
  "turn towards food you can see" and "turn away from teeth". Evolution is free to
  strengthen, invert or discard them, so hunting and fleeing are visible in the
  first minute instead of the thirtieth hour.
- **Shape tells you the job, colour tells you the family.** Leaves, jaws, tails
  and eyes have unmistakable silhouettes. That leaves colour free to be inherited,
  so every lineage has its own pigment and you can watch it drift.
- **The water remembers.** Creatures stain the water with their pigment, so
  territories, migrations and massacres show up as washes of colour.

## How it should feel

Calm, tactile, slightly mischievous. A child should be able to make something
happen within ten seconds, and a biologist should be able to argue with it for an
evening.

## What it is not

- Not a management game: there are no goals, scores or fail states.
- Not a physics-accurate biology model. It is an _honest_ one: energy is conserved
  and booked in a ledger, and the same recipe always replays the same history.
