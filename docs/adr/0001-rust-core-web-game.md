# 0001: The simulation is a Rust core, the game is a web page

## Context

The game has to run a thousand creatures, each with a body of up to sixteen cells and a
neural network, at sixty frames per second, and it has to run them hundreds of times
faster than real time for time-lapse and for balancing. It also has to be opened by a
child with a single click.

Considered: a native game in an engine (Godot, Bevy), which nobody opens by clicking a
link; plain TypeScript, which is several times slower at this and cannot promise the same
arithmetic everywhere; and GPU compute, which is fast but hard to make deterministic, to
test, and to change.

## Decision

- `crates/sim` is the whole simulation. It has no dependencies, no clock and no I/O.
- `crates/sim-wasm` exposes it through a thin C ABI. There is no wasm-bindgen: a few
  dozen functions and two buffers do not need generated glue, and we can read every line
  that crosses the boundary (`src/sim/core.ts` is the mirror image of it).
- `crates/lab` runs the same core natively and in parallel, for balancing and measuring.
- Everything else is TypeScript, built by Vite.

`sim.wasm` is not committed. `npm run dev`, `build` and `test` build it first, which costs
nothing when no Rust file has changed.

## Consequences

- Whoever works on the game needs Rust and Node. The web part alone cannot be built
  without Rust.
- An experiment that takes an hour in a browser takes seconds in the lab.
- SIMD is switched on for WebAssembly. Browsers from before 2021 cannot run the game.
