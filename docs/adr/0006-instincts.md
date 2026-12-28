# 0006: Brains are born with instincts

## Context

Evolving useful behaviour from random networks takes days, and nobody watches a dish of
twitching blobs for that long. Scripted behaviour would be instant, and a lie.

## Decision

A brain has two layers. Reflexes connect every sense to every action with a single weight.
A few hidden units with memory do what reflexes cannot. Founders and strangers are born
with weak, sensible reflexes: turn towards food, chase prey, flee from danger, keep off the
shore, glow when it is dark. It is one short table for everybody (`INSTINCTS` in
`brain.rs`). It fits every body because the senses do the choosing: "food" is whatever this
body can eat, and "danger" is whoever could bite it. Only pickers get an edited copy
without fear, since where there is a carcass there is somebody with teeth.

From then on it is only inheritance and mutation. Nothing protects an instinct that does
not pay.

## Consequences

- Hunting, fleeing and grazing can be seen in the first minute, and still change over
  hours. Lineages lose their fear when there is nothing to be afraid of.
- Since reflexes are single numbers, the card of a creature can put them into words
  ("flees from bigger mouths") and draw them.
- Drawn creatures get the same table, so what a child draws knows what to do with itself.
- How strong the instincts are is an ink. At zero, newcomers start with a head full of
  noise, and one can see how much they were worth.
