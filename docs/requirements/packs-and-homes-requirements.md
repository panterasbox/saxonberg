# Packs and homes, part one: one person publishes a place — requirements

> **Status: DRAFT, being written with the owner since 2026-12-31. Not agreed. Nothing may be planned from it yet.**
> **Kind:** feature · **Leads from:** kernel (first consumer: the hut, a stranger's one-room place)
> **Seeded by:** [publication-slate](../slates/platform/publication-slate.md) §§ 7–11 ·
> [gitlab-and-packs-slate](../slates/platform/gitlab-and-packs-slate.md) ·
> [authoring-walkthroughs-slate](../slates/platform/authoring-walkthroughs-slate.md) § A

**The test [the owner]:** *A stranger opens their first place, and nobody else in the game notices anything except a new door.*

## What already exists

- Content is edited in the game, by typing or in the browser, by whoever holds the ground.
- Everybody has a home they may write in, and a sandbox to try things in.
- A GitLab account can be linked in the account settings. It says who somebody is and nothing more.
- A pack already in the game can be brought up to date without a restart.
- Ground can be made public or taken offline.

*Therefore what is new here is:* a home that is a copy of a repo · starting a pack · publishing one that was never there before · bringing
back the version before.

## In, and out **[DECIDED — the owner: "yeah that split works"]**

| in | where the rest goes |
|---|---|
| a home connected to a repo | suggesting a change to somebody else's place → part two, *working with others* |
| starting a pack, and trying it in the sandbox | asking a neighbor for a door → part two; here the neighbor puts it in themselves |
| ground, handed out by the Prime Minister | asking an office for ground → part two |
| publishing: what it adds is shown, somebody says yes, no restart | committees, seats, `/studio` → part two |
| still there after a restart; back to the version before | scripts → the box build |
| a pack touches its own ground and no other | review juries → the review build. Until then the yes is the Prime Minister's |
| every pack says its license (#466) | purses → the money build |

## The surface

### Connecting a home **[DECIDED — the owner, 2026-12-31]**

| typed | what happens |
|---|---|
| `git clone <address>` | the home becomes a copy of that repo. What was written before is kept, and shows as not committed |
| `git status` | what has changed and is not committed |
| `git diff` | the changes |
| `git commit "<message>"` | ⭐ commits **and pushes**, under your name. There is no `push` |
| `git pull` | brings in what you did elsewhere |

- *Why commit pushes:* a copy on our server is not promised to be kept, so a commit left there would look safe and not be.
- Nothing commits by itself, and nothing asks you to.
- If the game's account has not been let into the repo, the refusal says how, with a link, and typing it again goes on.
- A home with no repo says, beside the files, that it is saved nowhere else.

### Starting a pack, and trying it **[DECIDED — the owner, 2026-12-31]**

| typed | what happens |
|---|---|
| `pack new <name>` | makes a small place that already works, in your home: a room, a lamp, somebody who says hello, and the file that says what the pack is. Asks one thing, the license, with Creative Commons already picked |
| `pack try <name>` | takes you into your sandbox and stands you in it, from wherever you are |
| `pack leave` | puts you back where you were |

- What you change while standing in it changes at once.
- What is broken is said as you go: a door to nowhere, a recipe wanting what does not exist.
- Nothing made inside can leave.
- ⭐ **Friends may come in and look**, before anything is published. They are asked by name, come and go as they like, and carry
  nothing out either.
- The wardrobe and its like stay as they are.

### Publishing **[DECIDED — the owner, 2026-12-31]**

| typed | what happens |
|---|---|
| `pack publish <name>` | reads the commit, shows what it adds to the world, asks whether it is all yours to share, and sends it for a yes. Uncommitted work stops it, and it says so |
| *(the yes)* | in the inbox of whoever says it: the same summary on top, the changes under it. Yes, or no with a reason |
| `title open` | ⭐ **the author chooses when it opens.** The yes makes it ready and shows nobody anything |
| `title close` | shuts it: says so to those inside, sees them out, and its doors say closed |
| `pack back <name>` | the version before, with everything people did there since left as it is |

- *`title open` and `title close` are today's `title publish` and `title offline` under plainer names: the act is the ground's, and
  "publish" now means one thing.*
- **The summary** lists places, people, goods, money, ways in, code, problems and the license. Each line that is not *none* says how
  many and which.
- **A problem stops it** and names the file. A name that leads nowhere is said and does not stop it.
- **After the first**: words, looks and behavior go live when the author publishes them. Anything that adds to the world is asked
  about again. An update to an open place shows at once, unless the author says to wait.

### Going away: closing up, and being pulled **[the difference is the owner's, 2026-12-31: "if someone actually needs to offline something and yank it from the game that's its own thing"; the workings PROPOSED]**

| | **closing up for good** | **pulled** |
|---|---|---|
| why | the author is done with it | something is wrong and it has to stop now |
| who | the ground's holder | the holder; a constable, for a day, with a reason (authoring-walkthroughs § *Closing a place in an emergency*); a court; the Prime Minister |
| those inside | told, given time to leave, seen out | out at once, and told why after |
| its people, its stock, its own things | go with it | stop where they are. Nothing in it moves, sells or pays |
| ⭐ **what others left there** | goes back to them, by way of the lounge's lost and found, with a message | **stays put, untouched**, until it is settled: it comes back with the place, or goes home if the place never does |
| its goods already out in the world | theirs who hold them | the same, unless what is wrong is the thing itself; then those stop too (pipeline-edge-cases § *Striking a version*) |
| can it be undone | publish again | yes, as it was, to the minute |

- **Pulling needs no working pack.** It has to be possible when the place itself is broken, from outside it, by its name.
- **It says so where people look**: the door, the map, the author's inbox.

### Ground

The author asks; the Prime Minister carves it and hands it over with the commands there are. The pack then sits on it and reaches
no further. Handing it over is said in the author's inbox, with where it is.

### What trying it found, and this build must mend *(build-2's hut, 2026-12-31)*

The hut went into a running game and outlived a restart, so the road is there. These stand between that and the test:

1. **Nobody else pauses.** Today the game stops for 4 to 6 seconds at each publish.
2. **An author can do it**, from their own home, and do it again. Today only the executive may, and the second time is refused.
3. **What was published is what is there.** A lamp added to a standing room is in the room.
4. **An update leaves play alone.** What people lit, moved, opened or left stays as they left it.
5. **Nobody is stranded.** A place that closes or goes says so to those inside and lets them out, and a door to it says that it is closed.
6. **The door is seen by whoever is standing there**, when it appears.
7. **Taking a place away takes all of it**: its ground, its group, its record.

## The drive

Two people and the Prime Minister. **Ana** has never made anything. **Ben** is next door, talking to somebody, for the whole of it.

### Blocking drive

| # | who | does | sees | pace | how |
|---|---|---|---|---|---|
| 1 | Ana | links GitLab in settings; `git clone` of an empty repo | told to let the game's account in, with a link; does; it goes through | instant | player, against a stand-in GitLab |
| 2 | Ana | `pack new hartwell` | asked the license, once; the files it made | instant | player |
| 3 | Ana | `pack try hartwell`, `look` | a lit room, a lamp, somebody who says hello | instant | player |
| 4 | Ana | changes the lamp's words standing there; `look` | the new words | instant | player |
| 5 | Ana | asks a friend in; the friend picks up the lamp and leaves | the friend is out, and has no lamp | instant | player |
| 6 | Ana | points a door at nowhere | told which file and what | instant | player |
| 7 | Ana | `pack publish hartwell` with nothing committed | stopped, and told why | instant | player |
| 8 | Ana | `git commit "Hartwell"`; `pack publish hartwell` | the summary; she says it is hers; it is sent | instant | player |
| 9 | PM | carves the ground, hands it over; reads the summary; says yes | Ana's inbox has both | instant | player |
| 10 | Ben | looks | nothing new | instant | player |
| 11 | neighbor | puts a way in on their own ground | — | instant | player |
| 12 | Ben | tries the door | it says it is closed | instant | player |
| 13 | Ana | `title open` | Ben, still talking, sees the door open and **nothing else**; the game does not pause | instant | player; the pause measured |
| 14 | Ben | walks in, puts out the lamp, sets down a cup, stays | — | instant | player |
| 15 | Ana | changes what the person says, adds a stool; commits; publishes | asked about the stool and not the words; after the yes both are there, the lamp is still out, the cup is where Ben put it | instant | player |
| 16 | Ana | publishes a pack whose file lies on somebody else's ground | refused, naming the ground | instant | player |
| 17 | PM | restarts the world | Hartwell, the stool, the cup, the dark lamp, Ben inside | short | staged |
| 18 | Ana | `pack back hartwell` | no stool; the cup and the lamp as they were | instant | player |
| 19 | Ana | `title close` | Ben is told, and is outside; the door says closed | instant | player |
| 20 | PM | opens it again, Ben goes in with his cup; pulls it, from elsewhere, with a reason | Ben is out at once and told why; the cup is still inside; put back, all is as it was | instant | player |
| 21 | Ana | closes it up for good | Ben has a message and finds his cup in the lost and found; nothing of Hartwell is left; the neighbor's door does no harm | instant | player |
| 22 | Ben | looks at Hartwell in its own light, by day and by night, before 19 | it can be seen | short | player |

### Soak drive

A place published, updated weekly and left alone for a season of game time: still whole, still hers, and nothing piling up.

## Acceptance

1. The test at the top, with Ben's screen as the evidence: from 8 to 15 he sees the door and nothing else.
2. The longest pause anybody feels at a publish is one nobody would remark on. *(The number is the plan's to propose and the owner's
   to accept; the hut's was 4 to 6 seconds.)*
3. Everything in *What trying it found* is gone.
4. Somebody who has never seen the project gets from an empty home to a place their friend can stand in, reading only what the
   game tells them.
5. Every pack we ship says its license.

## Still to write

The lens pass · collisions · what each refusal says · help topics · what the browser editor shows for a home, a pack and a publish.
