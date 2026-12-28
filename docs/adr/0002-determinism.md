# 0002: The same recipe replays the same history everywhere

## Context

A link should show others the same world. A balance change should be judged on the same
worlds as before. A bug that shows up after three hours should show up again.

## Decision

- All randomness comes from one seeded generator that belongs to the world.
- The core only uses `+ - * /` and `sqrt`, which IEEE 754 defines exactly. Sines,
  exponentials and the like come from `math.rs`. Methods such as `f32::sin` are not
  allowed in the core, because every platform rounds them differently.
- Nothing iterates over a hash map, and nothing depends on threads or on time.
- The world advances in ticks of 1/30 s. Speed changes how many ticks fit into a frame,
  never their length.
- `World::hash` is the fingerprint of everything. `tests/parity.test.ts` runs the same
  world natively and in WebAssembly and compares fingerprints.

## Consequences

- Recipes are tiny: a seed and the inks that differ from their usual level.
- As soon as a player touches the world (feeds, stirs, pours ink) it is a different one.
  Such worlds are saved whole; see [0012](0012-recipes-and-drops.md).
- Any change to the core changes the history of every recipe. That is fine, but the seeds
  in the cookbook have to be tried again (`npm run taste`).
- The approximations are also faster than the real thing, and the compiler can vectorise
  them.
