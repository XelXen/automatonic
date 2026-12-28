# Balance

Nobody can balance an ecosystem by thinking about it. What follows was found by running
thousands of worlds, and mostly by being wrong first.

The numbers themselves are in two files: what players can change is in `inks.rs`, and
everything else is in `tuning.rs`, each with a sentence that says what it means. This page
says what they hold in check.

## What a healthy drop looks like

- **Somebody is always there.** The default drop has about 300 to 650 creatures after ten
  minutes, and it never dies out.
- **Nobody takes over.** The commonest species stays below a third of everybody.
- **There is more than one way to live.** Light and plankton feed the crowd. Somebody grazes,
  somebody hunts, and at the edges somebody lives off the dead, the mud, or other people.
  Not in every world, and not all the time.
- **It moves.** The average speed is around 1, plants included. Below 0.6 a drop looks like
  a garden. Some seeds are gardens, but it should not be all of them.
- **It is still like that after half an hour.** Species come and go, but the ways to live
  stay.

## How to find out

```sh
cargo lab survey 40 11     # forty worlds of eleven minutes: does everybody get by?
cargo lab survey 8 26      # and later?
cargo lab trial 8 4        # can every founder settle in worlds that are already full?
npm run taste -- 3 11      # what the recipes do to all this
cargo lab watch 6 30       # one world, when an average looks strange
cargo lab fates 6 12       # who dies of what
cargo lab brains 48 40     # are evolved brains worth anything?
```

Every command takes inks: `cargo lab survey 16 11 jaw=1 night=0.8`. One world proves
nothing, since worlds that differ only by their seed differ by a factor of two. Compare the
same seeds before and after, and at least sixteen of them.

### Where things stand

`cargo lab survey`, averages over the second half of each run:

|                                   | 40 worlds, 11 minutes | 8 worlds, 26 minutes |
| --------------------------------- | --------------------- | -------------------- |
| creatures                         | 528                   | 467                  |
| species with five members or more | 16.2                  | 16.4                 |
| commonest species                 | 20 %                  | 21 %                 |
| cells per body                    | 8.8                   | 9.4                  |
| speed                             | 0.95                  | 1.06                 |
| live on light                     | 57 % (40 of 40)       | 50 % (8 of 8)        |
| live on plankton                  | 33 % (40 of 40)       | 33 % (8 of 8)        |
| live on leaves                    | 3 % (25 of 40)        | 9 % (3 of 8)         |
| live on flesh                     | 4 % (30 of 40)        | 4 % (3 of 8)         |
| live on carrion                   | under 1 % (1 of 40)   | under 1 % (0 of 8)   |
| live on mud                       | 1 % (5 of 40)         | 1 % (1 of 8)         |
| live on others' sap               | 1 % (5 of 40)         | 2 % (1 of 8)         |
| have thorns / shells              | 22 % / 5 %            | 26 % / 11 %          |
| have jaws / lamps                 | 7 % / 5 %             | 17 % / 17 %          |
| starved, killed, died of old age  | 77 %, 14 %, 9 %       | 78 %, 12 %, 9 %      |

In brackets: in how many worlds there was never a minute without them.

`cargo lab trial 8 4 after=8` releases families of each founder into worlds that are eight
minutes old and counts descendants after four more. How many are left, compared to how many
were released:

| flower | hunter | lantern | mushroom | eel  | snail | urchin | sipper | picker | leech | grazer | drifter |
| ------ | ------ | ------- | -------- | ---- | ----- | ------ | ------ | ------ | ----- | ------ | ------- |
| 258 %  | 102 %  | 73 %    | 65 %     | 56 % | 52 %  | 32 %   | 27 %   | 17 %   | 16 %  | 5 %    | 0 %     |

Newcomers find every seat taken, so anything above 10 % is a living. Drifters are bodies
thrown together at random, and are supposed to fail. Grazers do badly here because the
default drop has too little meadow for them; in _The Meadow_ there are 500.

### The recipes

`npm run taste -- 3 11`: how many live on what in the world from the cookbook, and which
parts are more or less common than in the First Drop, over three worlds. "Lamp +54" means
that 54 more of every hundred bodies have a lamp.

| Recipe        | Alive | Light | Plankton | Leaves | Flesh | Others               | Parts                          |
| ------------- | ----- | ----- | -------- | ------ | ----- | -------------------- | ------------------------------ |
| First Drop    | 569   | 270   | 182      | 73     | 30    |                      |                                |
| The Meadow    | 2,055 | 1,256 | 6        | 501    | 47    | 243 on others' sap   | fin -29, eye -21, root +14     |
| Long Night    | 356   | 5     | 275      | 0      | 67    |                      | lamp +54, leaf -49, mouth +37  |
| Teeth         | 517   | 245   | 144      | 4      | 122   |                      | fin -16, leaf +15, jaw +14     |
| Armour Race   | 460   | 184   | 208      | 6      | 62    |                      | tail +20, venom +16, thorn +13 |
| Two Pools     | 697   | 369   | 264      | 26     | 29    |                      | leaf +33, root +26, thorn +18  |
| Whirlpool     | 392   | 144   | 186      | 5      | 50    |                      | root +35, mouth +9, fin +6     |
| Black Smokers | 356   | 10    | 251      | 0      | 90    |                      | lamp +55, tail +53, eye +48    |
| Deep Winter   | 324   | 140   | 159      | 4      | 20    |                      | fin -13, tail +9, pouch +8     |
| Soup          | 559   | 22    | 438      | 0      | 95    |                      | leaf -47, fin +47, lamp +44    |
| Titans        | 1,244 | 840   | 54       | 260    | 37    | 23 on mud, 28 on sap | root +39, eye -35, leaf +31    |
| Thunderstorm  | 491   | 107   | 313      | 1      | 68    |                      | fin +40, volt +29, venom +27   |
| Last Light    | 686   | 412   | 210      | 10     | 13    | 29 on mud            | lamp +17, fin -16, pouch +9    |
| Odd Bodies    | 331   | 82    | 220      | 2      | 19    |                      | fin +24, tail +21, eye +18     |

A recipe earns its place when it changes who is there, not only how many. Two of them also
change on the way, which averages hide: in the Last Light the sun goes out for good, and in
a Deep Winter it comes back every spring.

### What brains are worth

`cargo lab brains 48 40` lets 48 worlds evolve for forty minutes. Then everybody draws a lot: a
third keep their brains, a third get the one that their first ancestor arrived with, and a
third get noise. Bodies, water and neighbours stay the same. This is how many children
swimmers have in the next five minutes with their own brains, compared to the others:

| Worlds                              | Generation | Than with their ancestor's | Than with noise |
| ----------------------------------- | ---------- | -------------------------- | --------------- |
| the usual, after 10 minutes         | 10         | 1.05 times (0.94 to 1.18)  | 7.3 times       |
| the usual, after 40 minutes         | 31         | 1.24 times (1.09 to 1.41)  | 5.6 times       |
| the usual, after 100 minutes        | 52         | 1.12 times (0.98 to 1.29)  | 3.7 times       |
| all born clueless, after 40 minutes | 27         | 1.62 times (1.30 to 1.98)  | 2.4 times       |

In brackets: where the number would lie nineteen times out of twenty if the worlds were others.

Swimmers live by their brains, and plants hardly notice what they have. Evolution improves a
little on the instincts within forty minutes, but does not get any further in a hundred. Where
everybody is born clueless, it finds something that works by itself.

## What keeps whom in check

- **Plants** shade each other (`SHADING`), and use up nutrients (`DRAW`). Grazers crop
  them, and a wide sun (`sunSize`) lets them carpet everything. Its usual level leaves
  about two thirds of the water to swimmers.
- **Swimmers that sip plankton** need it to be patchy. New plankton buds off old plankton
  (`PLANKTON_BUDS`) until it is crowded (`PLANKTON_CROWD`). A swimmer that stays where it
  is eats its own seed corn.
- **Grazers** cannot bite below the stubble (`STUBBLE`), and get little out of sparse
  leaves. Without either they eat every world bare, and then they starve.
- **Hunters** get back only part of what a body cost (`flesh`), bite into thorns, and lose
  part of every bite to shells. They arrive after 45 seconds, when there is something to hunt.
- **Scavengers** need the dead to be worth the trip: carcasses fall into chunks (`CHUNK`),
  crumbs dissolve (`CRUMB`), and crushing jaws get more out of bones (`MARROW`).
- **Mushrooms** use up the mud where they stand. Most of what they take is of no use to them
  (`MUD_YIELD`), and leaves above ground spoil the roots.
- **Parasites** can only live off their hosts if that is all they do (`SAP_YIELD`), and
  hosts with shells, thorns or venom make it unpleasant.
- **Lamps** draw plankton closer (`LURE`), but only where the sun does not outshine them.
- **Everybody who becomes too common** falls ill (`COMMON`, `plague`).

## Learned the hard way

Numbers can be looked up. These could not.

**About plants**

- A plant must not count its own shadow. If it does, large leaves are a mistake and nothing
  ever grows beyond a seedling.
- Usefulness has to grow faster than size (`knack`). With a straight line, the best body has
  a little of everything, and every world ends with one species of everything-eaters.
- Lamps must not feed leaves, or plants shine on themselves.

**About food**

- If plankton falls evenly, the best strategy is to sit still with an open mouth. If it buds,
  it is to go where nobody has been.
- Smells have to reach further than eyes. Otherwise nobody ever finds what is out of sight,
  and nobody evolves a nose.
- Nobody should smell what they cannot eat. It only distracts them.
- Crumbs are worse than nothing: scavengers spend more on fetching them than they get.
- Mud has to run out. A resource that does not gets carpeted by whoever finds it first.

**About weapons**

- Thorns should hurt on impact, not by being near. Otherwise everybody keeps a distance, and
  touching never happens.
- When thorns are cheap, everybody has them, and everybody with a mouth starves.
- Hunters need meat to be a poor meal. With a good one they multiply until there is nobody
  left to hunt.
- The kind of jaw has to decide what looks tasty. Slicers that go after bones die in front
  of them.
- Parasites that are only a little bit parasites win everything, unless hosts can defend
  themselves and sap feeds nobody but specialists.
- Warning colours have to work (`appeal`), or venom protects nobody who has it.

**About bodies**

- Bending a body must not move it, or worms swim without paying for it.
- Newcomers have to spend their first energy on growing up, not on children.
- Eyes need light. If they do not, nothing is ever hidden by the night.
- Every founder must be able to see or smell what it lives on. Leeches could not see their
  hosts for a long time, and were taken for a bad design.

**About time**

- Look at thirty minutes, not only at ten. An earlier set of numbers looked lively after
  ten. After thirty, a fifth of everybody lived on mud, half of all bodies had thorns, and
  one in a hundred was a hunter.
- Restoring a save must not run any rule, not even one that should change nothing. It did
  once, and the world continued differently.

**About luck**

- Count the children of somebody, not all who descend from them. In the first world we looked
  at, creatures with evolved brains outgrew the others three to one. Over 24 worlds nothing was
  left of it.
- Random recipes need limits (`BEARABLE` in `cookbook.ts`). Islands and pools can leave too
  little water, a wide sun lets plants carpet everything, and a hard winter in a hot drop
  kills everybody. With the limits, 64 of 64 surprises were alive after eight minutes, with
  65 to 1,320 creatures.
