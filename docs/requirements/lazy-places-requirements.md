# Lazy places — requirements

**Kind:** refactor (its first part is a defect)
**Leads from:** kernel (first consumer: every place in the launch world, and the test world the drives use)
**Scope estimate:** one shared mechanism changes (how a place comes into memory), so the plan's consumer census is the work.
About 6 waves, 15 blocking steps.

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

Therefore what is genuinely new here is: ways that wait, the zone being told somebody came in, its say over what else loads, and
the gate.

## Goals

1. Making a place makes that place and what is inside it, and no other place.
2. What else comes with it is the **zone's** decision, made once, for the scene as a whole.
3. Nobody playing can tell, except that the game starts sooner.
4. A start where nothing changed does not redo the work of installing.
5. Stock is not made, destroyed and made again.
6. The server tests start from one pre-built file, if the spike's last step holds.
7. A gate fails when making one place makes another.

## Non-goals

- **Every olive its own object** → a content question, on `test-time-slate` § 5a.
- **Moving content, documents and source** → its own job, first.
- **What the staff's trade does while nobody is there** → `unobserved-economy-slate`. See the open question below.
- **Copying a ready-made world for each drive** → `test-time-slate` § 5.
- **Starting things when somebody comes in** (the bakery's mixer) → `staging-slate`, where a scene says what is present and in what
  state. This build gives it the moment to start from: the zone is told, and may bring the back room and the mixer in it.
- **Making one object cheaper** → `test-time-slate` § 5a, item 5.
- **Moving old saved data forward** → nowhere, deliberately.

## Placement

The kernel. A second venue or a second pack needs nothing. A private copy of the game wants all of it.

## Collisions

Everything that asks what is next door: light through a doorway, a call or a smell from the next room, weather and drafts, fire
spreading, bees and beasts that wander, a rope pulled through a door, following and going home, a mine's air, the harbor and the
river, moderators' reach, travel consoles, and doors shared by two rooms. The plan lists every one, and the drive touches each kind.

## The surface

**Who decides.** The owner, 2026-12-31: *"a player moving through an exit loads the next room. it also loads a zone. that zone can
decide on its own terms what if anything else gets loaded along with it … let the Ideas speak for the entire mise-en-scène as one
thing."*

| | its part |
|---|---|
| **the way** | loads the next place when somebody goes or looks through it, and nothing more |
| **the zone** | is told somebody came in, and says what else loads. The nearest zone speaks first, then each zone around it that the person has just entered |
| **a warren** | says which copies of its places there are; each copy's own zone speaks for that copy |
| **a locality** | nothing. It is the map's names, not the stage |
| **places, people, things** | do not load or call one another to set a scene |

**What a zone says when its author has written nothing:** what can be seen, heard and smelled from where the person came in, at
most two places away and less behind a shut door. So a room lit by its street stays lit. Where that crosses into another zone, the
zone asks the other for that one place; the other zone is not told that anybody came in, so nothing spreads.

**What an author can write on a zone:** *when somebody comes in at this place, these come too.* The back room of the bakery stands
when you walk in at the front. The line names the place, because a zone may hold many: today Market Street is one zone, and so are
the lounge and Saxonberg. Giving each shop a zone of its own is content, and is not in this build.

| you | what comes into memory |
|---|---|
| go somewhere | that place, and what its zone says |
| read a map, a route, a travel board or a way's name | nothing. These read records |
| do something that names a far place (call, travel, send goods) | that place |

*Not loaded yet* is never an answer. Staff at work follow the same rule as players.

- **The command sheet:** none. No command is added or changed.
- **The transcript:** unchanged, word for word, for: `look` with its ways out, a door's state in that list, a room lit from the
  street, a call and a smell from next door, a way to somewhere not built yet, a one-way exit, the travel board.
- **What others see:** unchanged. Making a place says nothing to anybody.
- **Names:** none.
- **Defaults and settings:** none.
- **Costs and who may:** none.
- **What happens on its own:** the zone's say, once each time somebody comes in from outside it, or moves to another of its
  places. Being in a place has already brought what is beside it, so the next step is ready.
- **Who carries it:** every place, in every pack.
- **The tropes it plays:** none, machinery.
- **The law's notes:** none.
- **The author's surface:** the zone row's new line above, and a zone class of the author's own for anything a line cannot say. A
  row's `exits:` are written as now. A way to a row that does not exist still becomes *not built yet*
  and still tells its author, without making anything. A class name that does not exist is still named at the start, in the same words.
- **The screen:** none.

### For whoever runs the tests

- The tests use the pre-built file on their own. After an edit it is brought up to date before the run.
- It never runs old code: if it cannot be brought up to date, the run stops and says so.
- It says so when saved compiled pieces were turned down.
- There is a switch to run the ordinary way. The file stays in its own worktree.
- No security check is changed for it.

## Surface decisions

1. **The zone's default brings what the senses reach; they do not go without.** A shop lit by its street is dark when the street is missing, and
   *not loaded* is not an answer. *Decided by lens 3a (the fiction cannot betray itself).* This also mends today's silent loss
   when a neighbor has been let go.
2. **It stops there.** Only somebody coming in makes a zone speak. A place that a zone brought does not.
3. **The zone and not the room.** A room that loads its neighbor, a clerk who loads a room, a door that wakes a shop: each is a
   private arrangement nobody can read as a whole. *Decided by the owner, and by lens 2: an author reasons about the scene in one
   place.*
4. **A start with nothing changed** means the same packs and the same build of the game. If either differs, class names are checked.
5. **The storage library and the TypeScript compiler** load when something is stored or compiled, not at the start.

## ⚠ Open: the staff's workplaces

At the start of the game the staff roster brings up every workplace with somebody on shift: the bar, the Post, the shops on
Market Street. That is separate from the ways out. *Proposed:* leave it. Each workplace comes up alone, without its street. The
staff trade while nobody is there, and nothing yet works out what they would have done, so if they were not standing the bar's
orders on the front page would not appear until somebody walked in. Changing that is `unobserved-economy-slate`, a build of its own.

## Lens pass

1. **Pedagogy** — none: machinery.
2. **Expression** — an author says once, on the zone, what a scene needs; saying nothing gives a scene that reads right. Joining a
   new town to an old one slows nobody's start. *Invariant; what a zone brings is title.*
3a. **Immersion** — the world answers the same whether or not it is in memory. *Invariant.*
3b. **Participation** — none.
4. **Values** — none; morally neutral.
5. **Continuity** — holds in every epoch: a road, a rail line and a console are all ways.
6. **Economy** — the staff's trade is left as it is, on purpose (above).
7. **Governance** — a stranger's place joined to ours no longer spends our start.

## The drive

### Blocking drive

1. `instant · staged` Make one place with four ways out: no other place was made. Again for a place with a shared door, and
   for a travel console.
2. `instant · staged` A zone whose row says the back room comes too: walk in at the front, and the back room stands. Walk in by a
   zone that says nothing: only what can be seen, heard or smelled from there. The next zone over was not told.
3. `instant · player` `look` there: the ways out read word for word as before, the locked door as locked.
4. `instant · player` A room with no lamp, lit from its street: by day it is bright.
5. `short · player` The same room at night, the street's lamps burning: it reads as it did before the change.
6. `instant · player` Somebody calls out two places away: you hear it, from the right direction. Three away: you do not.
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

1. `span` A week of staff at work with nobody near: orders, wages and stock move as before. *(Staged twin: one shift.)*
2. `span` Places let go and brought back over several days lose nothing they should keep. *(Staged twin: step 11.)*

## Acceptance criteria

- The start of a world makes the workplaces with staff on shift and what is inside them, not the streets between.
- A restart with nothing changed is faster than before, both ways measured on one machine. The amount is reported, not promised:
  none of these savings has been measured.
- After a restart no step a player takes in the launch world waits more than one second.
- Nothing in the transcript list above reads differently.
- The full server tests run both ways with the same count and the same results.
- One place that makes another fails the gate, and so does a person or a thing that loads a place to set a scene.
- An author can read, on one zone, everything that comes with a scene.

## Cross-references

[boundary.md](../subsystems/boundary.md) · [residency.md](../subsystems/residency.md) ·
[location-graph.md](../subsystems/location-graph.md) · [content-packs.md](../subsystems/content-packs.md) ·
[live-ops.md](../subsystems/live-ops.md) · [testing.md](../testing.md)
