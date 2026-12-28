# 0010: The page asks the worker for frames

## Context

The simulation runs in a worker, so that a heavy world never makes the interface stutter.
If the worker pushed frames at its own pace, they would pile up on a slow page and run dry
on a slow worker.

## Decision

The page asks for the next step when it starts to play a frame, and keeps one in reserve.
A request says how many ticks to run and how many milliseconds that may take. The answer
holds everything the renderer needs in one buffer, which is transferred, not copied, and
handed back with the next request. Every request and every frame carry the number of the
world they belong to; frames of a world that has been left are thrown away.

Saves, clicks, specimens and the like are ordinary messages with a reply.

The page has a second instance of the core for its own use: portraits, and the sketchbook.

## Consequences

- Speed is only a number of ticks per frame. *As fast as possible* is a number that is
  never reached within the time allowed.
- When the machine is too slow, the world runs slower, but smoothly.
- The picture is one tick behind the simulation. Nobody notices.
- No `SharedArrayBuffer`, and so no special HTTP headers: the game can be hosted anywhere,
  even as plain files.
