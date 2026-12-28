# 0008: Our own WebGL 2 renderer, with creatures drawn in one call

## Context

Everything on screen should look painted, up close and from afar, at any zoom, in two
styles. Sprites would be blurred or huge; a general engine would be a large dependency
that we would fight for every brush stroke. WebGPU would be nicer to write for, but does
not run everywhere yet.

## Decision

`src/render` is a small WebGL 2 renderer made for this game.

- Every cell and every skin is a quad. One instanced draw call covers all creatures; the
  fragment shader decides per pixel which part it is and paints it from distance
  functions. Outlines, shading and patterns are computed, so they are sharp at any zoom.
- The core publishes positions at two moments, and the vertex shader glides between them.
  The page never touches individual creatures.
- Water, light and currents are drawn from the same lattice that the creatures feel.
  Pigment from births and deaths is dropped into a texture that flows with the current.
- The pixel style is the same scene at a low resolution with ordered dithering, not a
  second set of drawings.

## Consequences

- No assets, no loading, and about 1,500 lines to understand.
- A new body part needs a painter in `creature.frag` and an entry in the table of extents
  (`extents.ts`), which tells how far its drawing reaches beyond its cell.
- The fragment shader is large. Compiling it is the longest part of starting the game.
- When frames take too long the resolution goes down before anything else does; see
  [0016](0016-pixels.md).
