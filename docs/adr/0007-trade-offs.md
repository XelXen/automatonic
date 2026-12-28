# 0007: Food webs are kept alive by trade-offs, not by rules

## Context

Simulated ecosystems tend to end with one species of green slime, or with nobody. It is
tempting to add a rule against that: a head-count limit per species, a helping hand for the
rare.

## Decision

There are no such rules. Every way of life has to pay for itself, and every part has to
cost something. What keeps the web together:

- energy is booked in a ledger; nothing is created except by light, vents and plankton,
- leaves shade each other, but never the plant that they belong to,
- grazers leave a stubble that they cannot bite any lower, and get less out of sparse
  meadows,
- plankton buds where it is thin, so that it pays to move to where nobody has been,
- specialists beat generalists, because a gut that can do everything does nothing well,
- meat is a poor meal, so that a world only feeds a few hunters,
- plagues strike whoever is most common (*fate*, an ink that is usually low).

## Consequences

- Balance is work. `docs/BALANCE.md` has the numbers and what each of them is for, and
  `cargo lab survey` tells within a minute whether a change was an improvement.
- Some recipes end badly. That is allowed: *Last Light* is meant to.
- Strangers drift in from time to time, which refills empty niches. That is an ink too,
  and works without if you turn it off.
