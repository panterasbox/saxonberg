# Lazy places — requirements

**Kind:** refactor (its first part is a defect)
**Leads from:** kernel (first consumer: every place in the launch world, and the test world the drives use)
**Scope estimate:** one shared mechanism changes (how a place comes into memory), so the plan's consumer census is the work.
About 5 waves, 15 blocking steps.

A place in Saxonberg is meant to come into memory when somebody's act reaches for it. Since 2026-05-22 it has not: making a
place also makes whatever each of its ways out leads to, and so on through the world. The owner, 2026-12-31: *"hasn't the whole
point from the very beginning to lazy load objects?"* This build puts that right and adds the check that would have caught it. With
it go four smaller costs at the start of the game and of the tests, because the same drives and the same suite prove them.

Seeds: `test-time-slate` § 5a, [lazy-places-slate](../slates/tech-debt/lazy-places-slate.md) (the reuse ledger).

## What already exists

- The rule: content loads when an act forces it, by following authored references (`antipatterns/universal.md`). Two gates hold
  it, on the start list and on searches. Neither sees a way out.
- Some ways already wait: a dormitory door, a ferry, a rented room.
- The map and route-finding read a record of the world's shape, not the places.
- Places nobody uses are already let go. When a neighbor has been let go, light, sound and smell from it are dropped without a word.
- Sight, sound and smell reach at most two places away.

- **A zone already loads some of what goes with a room** as the room joins it: the house that runs it, the building it is
  part of, what stands on its horizon. The ruling of 2026-10-14 allows it: a zone may load its own insides.

Therefore what is genuinely new here is: ways that wait, a zone's say over what it keeps, and the gate.

## Goals

1. Making a place makes that place, what is inside it, and its zones: its own and every one above it, up to the root. It makes no
   other place.
2. Nobody playing can tell, except that the game starts sooner.
3. A start where nothing changed does not redo the work of installing.
4. Stock is not made, destroyed and made again.
5. The server tests start from one pre-built file, if the spike's last step holds.
6. A gate fails when making one place makes another.

## Non-goals

- **Every olive its own object** → a content question, on `test-time-slate` § 5a.
- **Moving content, documents and source** → its own job, first.
- **What the staff's trade does while nobody is there** → `unobserved-economy-slate`. See *What a workplace that waits does not do*.
- **Copying a ready-made world for each drive** → `test-time-slate` § 5.
- **A zone that starts something when somebody comes in** (the bakery's mixer) → `staging-slate`, with the first scene
  that needs it.
- **Making one object cheaper** → `test-time-slate` § 5a, item 5.
- **Moving old saved data forward** → nowhere, deliberately.

## Placement

The kernel. A second venue or a second pack needs nothing. A private copy of the game wants all of it.

## Collisions

Everything that asks what is next door: light through a doorway, a call or a smell from the next room, weather and drafts, fire
spreading, bees and beasts that wander, a rope pulled through a door, following and going home, a mine's air, the harbor and the
river, moderators' reach, travel consoles, and doors shared by two rooms. The plan lists every one, and the drive touches each kind.

## The surface

**The rule:** nothing loads until somebody's act needs it, and then only that. ⭐ **The one thing that comes eagerly is a place's
zones** (the owner, 2026-12-31): its own zone, that zone's parent, and so on up to the root, so the whole chain stands before the place
does. Each of them may load content of its own.

| you | what comes into memory |
|---|---|
| go through a way, or look through it | the place on the other side |
| look around where you are | nothing more, if the place has light of its own. If its light comes from next door, the place the light comes from. At a shore, the water at its edge |
| listen, smell, call out | nothing. A place that is not loaded has nobody in it to hear or be heard |
| read a map, a route or a travel board | nothing. These read records |
| read a way | nothing. What this side shows; the far place's name once you have been there |
| do something that names a far place (call, travel, send goods) | that place |

*Not loaded yet* is never an answer to something you did. Staff at work follow the same rule as players.

**When a scene needs more than that, its zone says so, case by case.** The owner, 2026-12-31: *"it's up to the zone what it wants to
load in from the premises. if the content relies on a workplace or business to be in mem then load it up, otherwise wait until a
player needs it like anything else. it depends on the story you're telling."* **A zone is staged like anything else**
(the owner, 2026-12-31): the same `props:` and `cast:` a place has. On a zone, `props:` is its set, the places of its own that stand
whenever it does, and `cast:` is its people. A zone that says nothing brings nothing. ⛔ It is never a default, and never a way around loading on use. Places,
people and things do not load one another to set a scene, and a business does not bring its rooms by being read.

⭐ **There is no universal rule about what a zone pulls in** (the owner): not for workplaces, not for staff, not for anybody. The zone
coordinates, and each author decides. What the launch zones say on the first day is content, changed on the row whenever the story wants
it: the lounge keeps Dave's Bar, because its orders are on the front page before anybody is in. The others start out saying nothing.

What a zone loads with a room today (the house that runs it, its building, its horizon) stays as it is.

- **The command sheet:** none. No command is added or changed.
- **The transcript:** unchanged, word for word, for: `look` with its ways out, a door's state in that list, a room lit from the
  street, a call and a smell from a loaded place next door, a way to somewhere not built yet, a one-way exit, the travel board.
- **What others see:** unchanged. Making a place says nothing to anybody.
- **Names:** none; `props:` and `cast:` are the ones in use.
- **Defaults and settings:** a zone keeps nothing unless its author says so.
- **Costs and who may:** none.
- **What happens on its own:** the first person into a place waits while it and any zone above it that is not yet standing are made.
  The first place of a start pays for the root; every place after it finds the root standing. If a start is ever heavy, that is where.
- **Who carries it:** every place, in every pack.
- **The tropes it plays:** none, machinery.
- **The law's notes:** none.
- **The author's surface:** a zone's row may say `props:` and `cast:`, as a place's does. ⭐ **Every exit is written on both sides**
  (the owner: *"I like exits to be explicit so when I read the mongo record I see what all it connects to just by reading the
  room"*): the `bidirectional:` shortcut is gone, its 16 uses are written out, and a row that still says it is refused and its author
  told. `exits:` are otherwise written as now. A way to a row that does not exist still becomes *not built yet*
  and still tells its author, without making anything. A class name that does not exist is still named at the start, in the same words.
- **The screen:** ⭐ a way you can see reads by what you see: open, shut, locked, or a window. *Open, as far as you know* is gone from
  every way (the owner: *"how would you not know if an exit is open if you're looking at it?"*). What only the far side could tell
  you, such as a doorman inside, you find out by trying, in the words trying has now.

### For whoever runs the tests

- The tests use the pre-built file on their own. After an edit it is brought up to date before the run.
- It never runs old code: if it cannot be brought up to date, the run stops and says so.
- It says so when saved compiled pieces were turned down.
- There is a switch to run the ordinary way. The file stays in its own worktree.
- No security check is changed for it.

## Surface decisions

1. **A look may fetch two things from next door: its light, and the water at a shore's edge.** A shop lit by its street reads as dark when the street is missing,
   which is a wrong answer to something you did. *Decided by lens 3a (the fiction cannot betray itself).* It fetches the place the
   light comes from, and that place fetches nothing.
2. **Sound and smell fetch nothing.** *Decided by the ruling of 2026-10-14: a place not in memory does not exist to you until
   something you do forces it to load.*
3. **Orchestration belongs to the zone,** never to a room, a clerk or a door, and it is written as staging. *Decided by the owner, and
   by `staging-slate` § 2: a zone's staging holds its rooms' stagings.*
4. **Zones load upward, never sideways or down.** A place brings its chain to the root. A zone does not bring its other places or its
   sister zones by being loaded.
5. **A start with nothing changed** means the same packs and the same build of the game. If either differs, class names are checked.
6. ⭐⭐ **Nothing reads another place's record to learn about it.** The owner, 2026-12-31: *"you dont' need the location graph to know what
   zone somethings in, the path tells you. why do you need to know the far rooms name? why would you know it without actaully stepping
   through the exit. thats why these patterns are in place. but yes get rid of all the peeking. the one exception is when the player
   actually looks into the next room with a command. that's not lazy loading anything that's executing the player's command and loading the
   room as if they passed through the exit but enforced by whatever the commands semantics are (scry or whatever else)"*. Whether a place
   is in memory never shows.
7. **The storage library and the TypeScript compiler** load when something is stored or compiled, not at the start.

## What a workplace that waits does not do

Nothing yet works out what its staff would have done meanwhile. While the Post is not in memory nobody there works a shift, earns a
wage or restocks; when it loads, whoever is due on shift is there. The rule of 2026-10-14 is that such work catches up when the
place loads. Building that is `unobserved-economy-slate`. An author whose story needs the work done has the zone keep the workplace.

## Lens pass

1. **Pedagogy** — none: machinery.
2. **Expression** — an author can join a new town to an old one without slowing anybody's start. *Invariant.*
3a. **Immersion** — the world answers the same whether or not it is in memory. *Invariant.*
3b. **Participation** — none.
4. **Values** — none; morally neutral.
5. **Continuity** — holds in every epoch: a road, a rail line and a console are all ways.
6. **Economy** — a workplace nobody keeps does no trade while nobody is there. *Title: the zone's author decides.*
7. **Governance** — a stranger's place joined to ours no longer spends our start.

## The drive

### Blocking drive

1. `instant · staged` Make one place with four ways out, three zones deep: its zones stand up to the root, and no other place was made. Again for a place with a shared door, and
   for a travel console.
2. `staged` Start the launch world with nobody signed in: the bar stands with its staff on shift and its orders on the front page. The
   Post, the studio and Market Street do not stand. Walk into the Post: whoever is due on shift is there.
3. `instant · player` `look` there: the ways out read word for word as before, the locked door as locked.
4. `instant · player` A room with no lamp, lit from its street: by day it is bright.
5. `short · player` The same room at night, the street's lamps burning: it reads as it did before the change.
6. `instant · player` Two people stand two places apart: one calls out, the other hears it from the right direction. Three apart: not.
7. `instant · player` A smell from next door reaches you.
8. `instant · player` Go through each kind of way: an open one, a door, one-way, a console, a ferry.
9. `instant · player` A way to a place not built yet refuses as before, and its author is told.
10. `instant · player` The map and a route across town answer, and make no place.
11. `staged` A neighbor is let go: `look`, light and sound still answer rightly.
12. `short · staged` Weather and a draft cross an open way; fire spreads through one.
13. `staged` **Restart with nothing changed.** Bodies, goods and doors are as they were left. Stock counts are the same, and
    nothing was made only to be destroyed.
14. `staged` Restart with one row changed: only that change is installed. With a class name spelled wrong: it is named at the start.
15. `instant · player` Straight after a restart, walk the launch world end to end: every step answers, and the slowest is recorded.

### Soak drive

1. `span` A week at Dave's Bar with nobody near: orders, wages and stock move as before. *(Staged twin: step 2, and one shift.)*
2. `span` Places let go and brought back over several days lose nothing they should keep. *(Staged twin: step 11.)*

## Acceptance criteria

- The start of the launch world makes what the lounge's row stages (the bar, and the office and kitchen its staff work in), and no
  other place.
- Straight after that start, with nobody signed in, the front page shows the bar's orders.
- A restart with nothing changed is faster than before, both ways measured on one machine. The amount is reported, not promised:
  none of these savings has been measured.
- After a restart no step a player takes in the launch world waits more than one second.
- Nothing in the transcript list above reads differently.
- The full server tests run both ways with the same count and the same results.
- The zones a place needs are counted and timed on their own, so a heavy root shows.
- One place that makes another fails the gate, and so does a person or a thing that loads a place to set a scene.

## Cross-references

[boundary.md](../subsystems/boundary.md) · [residency.md](../subsystems/residency.md) ·
[location-graph.md](../subsystems/location-graph.md) · [content-packs.md](../subsystems/content-packs.md) ·
[live-ops.md](../subsystems/live-ops.md) · [testing.md](../testing.md)
