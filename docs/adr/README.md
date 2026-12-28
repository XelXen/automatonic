# Architecture decision records

Why things are the way they are. Each record says what was decided, what spoke for and
against it, and what follows from it. Records are not rewritten when we change our minds:
add a new one, and mark the old one as replaced.

| #    | Decision                                                                            |
| ---- | ----------------------------------------------------------------------------------- |
| 0001 | [The simulation is a Rust core, the game is a web page](0001-rust-core-web-game.md) |
| 0002 | [The same recipe replays the same history everywhere](0002-determinism.md)          |
| 0003 | [Every rule of the world is an ink](0003-inks.md)                                   |
| 0004 | [Bodies are soft, and pulled back into shape](0004-soft-bodies.md)                  |
| 0005 | [Bodies grow from paired genes](0005-paired-genes.md)                               |
| 0006 | [Brains are born with instincts](0006-instincts.md)                                 |
| 0007 | [Food webs are kept alive by trade-offs, not by rules](0007-trade-offs.md)          |
| 0008 | [Our own WebGL 2 renderer, with creatures drawn in one call](0008-renderer.md)      |
| 0009 | [Shape is the job, colour is the family](0009-shape-and-colour.md)                  |
| 0010 | [The page asks the worker for frames](0010-frames-on-request.md)                    |
| 0011 | [One schema, generated from the core](0011-generated-schema.md)                     |
| 0012 | [Recipes live in the address bar, drops in the browser](0012-recipes-and-drops.md)  |
| 0013 | [The interface reads signals and calls the game](0013-signals.md)                   |
| 0014 | [The sketchbook grows creatures in the real core](0014-sketchbook.md)               |
| 0015 | [The music is the census](0015-music.md)                                            |
| 0016 | [Pixels go where the ink is sharp](0016-pixels.md)                                  |
| 0017 | [One desk, three layouts, and one row of vials](0017-layouts.md)                    |
| 0018 | [The desktop app is the same page in a thin shell](0018-desktop-app.md)             |
| 0019 | [A tag makes a release](0019-releases.md)                                           |

## Writing one

Copy the shape of any of the others: context, decision, consequences. Half a page is
plenty. Write it when a choice would surprise somebody who joins later, or when you had to
try more than one thing.
