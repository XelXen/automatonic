# 0016: Pixels go where the ink is sharp

## Context

A frame has 16 ms at 60 Hz, and most laptops draw a browser with the small graphics chip
beside the processor. On such a chip a close-up used to take 25 to 42 ms at 1920 × 1200.
Nearly all of it was spent per pixel, on the water and on the creatures.

## Decision

- The soft half of the picture, the wash with its light and caustics, is painted at half
  the size (`water.frag`). Everything sharp about the paper is added at full size: grain,
  shores, and pigment that dried along them (`paper.frag`).
- What is the same for a whole cell is computed per corner and handed to the fragment
  shader packed, and every quad is only as large as its drawing (`creature.vert`,
  `extents.ts`).
- Nothing is painted fully opaque. Intel's chips get up to four times slower when one draw
  call mixes opaque pixels with others, so `almost()` stops just short of it.
- `sharpness.ts` keeps a budget of pixels. It starts with a number that suits most
  machines, goes down when frames come late, and carefully up again when they do not. What
  proved itself is remembered for the next visit.

## Consequences

- The same close-ups now take about 20 ms at 2560 × 1600, which is nearly twice as many
  pixels, and the budget takes care of the rest. Faster machines paint every pixel.
- There is no quality setting, because nobody should have to look for one.
- Measure with `npm run speed`, and prove with `npm run stills` that the picture is still
  the same. The numbers to beat are in `AGENTS.md`.
- Timings only mean something in a visible window. Browsers slow down hidden pages.
