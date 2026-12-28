# 0015: The music is the census

## Context

A world that runs by itself for hours needs a soundtrack that does so too. Loops wear out,
and a sound for every event would be noise: there are hundreds of them per second.

## Decision

`score.ts` turns the species table into music. The eight most common species take turns in
a bar; hue gives the note, diet the octave and the instrument, numbers the loudness. All
notes come from one pentatonic scale, chords are built from the same scale, and every seed
has its own key, so nothing can clash. The number of voices swells and ebbs, so that it
rests now and then.

Events make small noises that are limited per kind and per second and get louder the
closer one looks. What the chronicle finds worth writing down gets a short song: the same
one every time for the same species.

All sounds are synthesised with Web Audio (`instruments.ts`).

## Consequences

- One can hear a species take over.
- No samples to load or to license.
- `score.ts` is pure and tested. How it *sounds* cannot be tested, but `npm run listen`
  records and draws it.
