# 0012: Recipes live in the address bar, drops in the browser

## Context

There are two things worth keeping: how a world was mixed, and what has become of it.
There is no server, and there should not have to be one.

## Decision

- The **recipe** is always in the address, readable and editable:
  `#seed=4&jaw=80&night=100`. Only inks that differ from their usual level are listed.
  Copying the address is sharing the world. What cannot be read is ignored.
- The **drop** is saved in IndexedDB every twenty seconds and when the page is hidden: the
  world bit for bit as the core writes it, together with the books about it (species,
  names, chronicle, river).
- Drops that are left for another one stay on the windowsill, up to five of them.
- On start, the last drop goes on, unless the address holds a different recipe that we did
  not write ourselves (`history.state` tells).

Saves carry a format number, and the core has one of its own. Old saves are refused
instead of misread; there are no migrations until somebody would miss their world.

## Consequences

- Nobody loses a world by clicking around, and nobody has to think about saving.
- Clearing the browser's data clears the drops. A drop cannot be moved to another
  machine yet; its recipe can.
- The order of inks may change freely, their keys may not.
