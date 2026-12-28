# 0017: One desk, three layouts, and one row of vials

## Context

The drop is the game; everything else lies around it on the desk. On a phone there is
hardly any desk. The jar with the body parts holds fifteen vials: stacked in rows they
covered the whole drop, and on a phone the lower ones were out of reach.

## Decision

- There are three layouts: `wide`, `narrow` for phones held upright, and `low` for phones
  held sideways. `layout` in `state.ts` says which one is on. The style sheets use the same
  two media queries, and both places have to change together.
- Vials always stand in one row. Swiping sideways moves the row, and dragging up or down
  pours. A finger decides with its first few pixels which of the two it meant.
- The drop shrinks or steps aside for whatever is open on the desk (`setInsets`), so that
  whoever turns a knob sees what it does.
- Touches on the picture belong to the game: pinching zooms the drop and not the page.
- After a few seconds without a touch the interface steps back. The first touch after that
  only brings it back, and does nothing else.

## Consequences

- A new panel has to say how much room it needs in every layout (`App.tsx`).
- Half of the smoke test is played by fingers on a small screen. Most mistakes of this
  kind cannot be seen with a mouse.
