# 0011: One schema, generated from the core

## Context

The core, the page and the shaders have to agree on the order of parts, senses and inks
and on the layout of every buffer. Three hand-written lists drift apart, and the symptoms
(teeth where fins should be) are confusing.

## Decision

The core is the only source. `cargo lab schema` writes `src/sim/schema.ts` with every
name, number and offset that the web side needs. Shaders get theirs as `#define`s from the
same file. The generated file is committed, and a test in the lab fails when it is out of
date.

Integers travel as the bits of a float, so that a snapshot is a single array.

## Consequences

- Adding a part or an ink makes the type checker list the places that still have to be
  dealt with, such as its words and its icon.
- Never edit `schema.ts` by hand.
