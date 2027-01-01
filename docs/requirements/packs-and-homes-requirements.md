# Packs and homes, part one: one person publishes a place — requirements

> **Status: AGREED — the owner, 2026-12-31, but for three topics reopened 2027-01-01: § *Still open*, at the end. No plan until they are answered.**
> Starts after the rename (!957) and the three-folder move.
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

### How one file points at another **[AGREED — the owner, 2026-12-31]**

*"I do think we should be going through all of our own work and changing absolute paths to relative paths where we can. like I should be able to yank out some code and run
it in another dir potentially for a lot of directories. or even if I just want to rename a dir I can do it in one place instead of hundreds."*

| written | means | survives |
|---|---|---|
| `./oven`, `../thing/oven` | from **this file's own folder**, as in every language | moving the folder anywhere, whole |
| `/pack/cuisine/thing/almond` | in another pack, by the short name this pack's manifest gives it | that pack's ground changing its name |
| `/world/lounge/place/bar` | the full address | nothing; for what is really fixed |

- *This changes an earlier proposal*, in which `./` counted from the pack's root. Counted from there, a folder could not be lifted out and set down elsewhere.
- **Inside a pack, near things point at each other the near way.** What is inside a folder should be able to leave with it.
- ⭐ **Moving is one act.** Moving or renaming a file or a folder, in the game or the browser, rewrites what points at it wherever you hold the pen, and lists
  what points at it from ground you do not.
- A row that extends another reads what it inherited from where that was written, and not from where it stands.
- **All of ours are changed over, by a script, in this build**: 6,211 references from a pack to itself, in 3,452 files, and as many of the 11,780 to other packs as
  have a pack to name *(counted 2026-12-31 over rows and documents; code not counted)*. The proof is the reshuffle's again: read out as full addresses, every one is what it was.
- **And kept so**: a full address to something in the same pack is refused when a file is checked, and the number left may only fall.

### Publishing **[DECIDED — the owner, 2026-12-31]**

| typed | what happens |
|---|---|
| `pack publish <name>` | reads the commit, shows what it adds to the world, asks whether it is all yours to share, and sends it for a yes. Uncommitted work stops it, and it says so |
| *(the yes)* | in the inbox of whoever says it: the same summary on top, the changes under it. Yes, or no with a reason |
| `startup <name>` | ⭐ **the author chooses when it opens.** The yes makes it ready and shows nobody anything (next section) |
| `pack back <name>` | the version before, with everything people did there since left as it is |

- **The summary** lists places, people, goods, money, ways in, code, problems and the license. Each line that is not *none* says how
  many and which.
- **A problem stops it** and names the file. A name that leads nowhere is said and does not stop it.
- **After the first**: words, looks and behavior go live when the author publishes them. Anything that adds to the world is asked
  about again. An update to an open place shows at once, unless the author says to wait.

### ⭐⭐⭐ One shutdown, at any size **[the owner, 2026-12-31: "we need to democratize the shutdown system we have for restarting the whole game, and localize the whole thing"; the workings PROPOSED]**

The game already knows how to stop well: it says why, counts down, warns whoever starts something that will not finish, sees acts
to their end, saves, and comes back with everybody where they stood. Today that is the Prime Minister's, for the whole game. It
becomes anybody's, for whatever they hold the pen over.

| typed | does |
|---|---|
| `shutdown <what> in 10m` · `at 9pm` · `at quiet` · `now`, with `--reason` | stops it |
| `shutdown cancel <what>` | calls it off |
| `startup <what>`, with the same times | starts it. ⭐ **This is how a place opens**, the first time and every time |
| `reboot <what>` | both, one after the other. With nothing named, the whole game, as now |

**What** is a path, so it is any size: the game · a city · a place · one room · **one kind of thing** (every copy of a sword).
Nothing named, and it is the ground you are standing on, never the game.

| | the whole game *(ships)* | a place | one kind of thing |
|---|---|---|---|
| who | the Prime Minister | whoever holds it, or holds the ground it is part of | whoever holds the pen on it |
| the countdown and the reason | to everybody | to those inside, and at its doors | to whoever carries one |
| the last minute | an act that will not finish says so | the same | the same |
| zero | acts end, saved, sockets close | acts end, saved, everybody is seen out to the nearest way | it stops working, in the hand |
| while it is down | the maintenance page | its doors say closed, and when it is back if that is known | it is still yours, and says it is out of order |
| coming back | everybody where they stood | what was left there is as it was | it works again, mended |
| the record | who, when, why | the same | the same |

- **`now` is the emergency.** No countdown; those inside are out at once and told why; everything in it stands still, and what others
  left there is not touched. It works on a place too broken to walk into. A constable may do it to somebody else's place for a
  day, with a reason, once the house has been asked or cannot be; a court may, for longer.
- **For good** is a shutdown nobody starts up again, said when it is done (`pack remove`): then what others left goes back to them by way
  of the lounge's lost and found, with a message, and nothing of the place is left.
- **An update that cannot go in while people are there** is a reboot of that place, and offers itself as one.
- ⛔ **The lounge is where people are seen out to when there is nowhere nearer**, so shutting the lounge is shutting the game.
- *`title publish` and `title offline` go: this is that act, done properly.*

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
| 13 | Ana | `startup hartwell` | Ben, still talking, sees the door open and **nothing else**; the game does not pause | instant | player; the pause measured |
| 14 | Ben | walks in, puts out the lamp, sets down a cup, stays | — | instant | player |
| 15 | Ana | changes what the person says, adds a stool; commits; publishes | asked about the stool and not the words; after the yes both are there, the lamp is still out, the cup is where Ben put it | instant | player |
| 16 | Ana | publishes a pack whose file lies on somebody else's ground | refused, naming the ground | instant | player |
| 17 | PM | restarts the world | Hartwell, the stool, the cup, the dark lamp, Ben inside | short | staged |
| 18 | Ana | `pack back hartwell` | no stool; the cup and the lamp as they were | instant | player |
| 19 | Ana | `shutdown hartwell in 1m --reason "stocktaking"` | Ben is told now and at the end, is outside, and the door says closed; next door, nothing | instant | player |
| 20 | PM | starts it up, Ben goes in; `shutdown hartwell now`, from elsewhere, with a reason | Ben is out at once and told why; the cup is still inside; put back, all is as it was | instant | player |
| 21 | Ana | `pack remove hartwell` | Ben has a message and finds his cup in the lost and found; nothing of Hartwell is left; the neighbor's door does no harm | instant | player |
| 22 | Ana | `shutdown` of her stool alone, while Ben sits on one he bought | his stool says it is out of order and is still his; started up again, it works | instant | player |
| 23 | Ben | looks at Hartwell in its own light, by day and by night, before 19 | it can be seen | short | player |

Then, with nobody watching but the script:

| 24 | every reference in every pack we ship, as a full address, before and after | the same, all of them | instant | the count |
|---|---|---|---|---|
| 25 | a folder of one of our packs is copied to another ground and started there | it works, and points at nothing where it came from | instant | player |
| 26 | that folder is renamed in the browser | one act; nothing broken; what others' ground said about it is listed | instant | player |

### Soak drive

A place published, updated weekly and left alone for a season of game time: still whole, still hers, and nothing piling up.

Waiver: this build has not started. It writes the soak drive as a file, and takes this line out when it does.

## Acceptance

1. The test at the top, with Ben's screen as the evidence: from 8 to 15 he sees the door and nothing else.
2. The longest pause anybody feels at a publish is one nobody would remark on. *(The number is the plan's to propose and the owner's
   to accept; the hut's was 4 to 6 seconds.)*
3. Everything in *What trying it found* is gone.
4. Somebody who has never seen the project gets from an empty home to a place their friend can stand in, reading only what the
   game tells them.
5. Every pack we ship says its license.

## The rest of the surface

**The rule every question of *who may* is answered by [the owner, 2026-12-31: "that's the power of the pen right? if you trace it all
back to who controls what code you should be able to answer this yourself"]:** whoever holds the pen on it, and nobody by holding
the ground around it. A city may shut its streets and not Ana's shop.

**How a person gets the words.** Every player character has `git`, `pack`, `shutdown`, `startup` and `reboot`, beside the authoring commands
they have now, everywhere. What they may do it *to* is asked at the act. A guest has none of them, and is told to sign in.

**An agent with a token** may do all of it but two: say *yes, this is mine to share*, and say yes to somebody's publish. Those are
asked of the person.

### What is said, word for word

```
> git clone https://gitlab.com/ana/home
Your home is now a copy of ana/home. 3 files you wrote before are kept, and not committed.

> git clone https://gitlab.com/ana/home          (the game's account not let in)
I can read that repo but not write to it. Add saxonberg-game to it as a Maintainer, then type this again:
https://gitlab.com/ana/home/-/project_members

> git status                                     (nothing changed)
Everything here is committed.

> git commit "Hartwell"
Committed and pushed: Hartwell (7 files).

> git commit "again"                             (the repo moved on)
Not committed. There is newer work in your repo. `git pull` first.

> git status                                     (no repo)
This home is not saved anywhere else. `git clone <address>` to connect it to a repo.

> pack new hartwell
License? 1. Creative Commons BY-SA (what ours use)  2. Creative Commons BY  3. My own terms
> 1
Made hartwell: a room, a lamp, and Odo, who says hello. `pack try hartwell` to go and stand in it.

> pack try hartwell
You are in your own copy of Hartwell. Nothing you make here can leave. `pack leave` to go back.

> pack invite Mara
Mara has been asked in.

> pack publish hartwell                          (uncommitted work)
2 files are not committed. Commit them and publish again.

> pack publish hartwell                          (no ground)
Hartwell has no ground yet. Ask the Prime Minister for some: `dm`, or their inbox.

> pack publish hartwell                          (reaches past its ground)
Not published. smithy/door.yaml is on ground held by the City of Terminus.

> pack publish hartwell
(the summary)
Is all of this yours to share? Name anything you borrowed, or say yes.
> yes
Sent. You will hear in your inbox.

> startup hartwell
Hartwell is open.

> shutdown hartwell in 10m --reason "stocktaking"
Hartwell shuts at 9:40 p.m. Pacific: stocktaking. Two people are inside and have been told.

> shutdown hartwell now --reason "the till is paying out"
Hartwell is shut. Two people were seen out.

> shutdown                                       (on ground you do not hold)
This ground is the City of Terminus's. You can shut down what you hold.

> pack back hartwell
Hartwell is as it was at "Hartwell", before "a stool". The stool is gone. What people did there since is kept.

> pack remove hartwell
Take Hartwell out of the world for good? One thing somebody left there goes back to them.  yes / no
```

**What others see.** Inside, the countdown: *Hartwell shuts in ten minutes: stocktaking.* and at the end *Hartwell is shut. You are outside.* At its
door: *Closed.* or *Closed until 10 p.m.: stocktaking.* Next door: the door opening when it opens, and nothing at any other time. Whoever left
something: *Hartwell has closed for good. Your cup is in the lost and found, at the bar.*

**What happens on its own.** Nothing commits, publishes or opens by itself. A shutdown with a time happens at its time. A constable's
ends after a day and the place comes back as it was. A place that fails while starting says so to its holder and stays shut.

**Defaults.** The license is Creative Commons BY-SA. An update shows at once if it can, and offers a reboot of that place if not. `shutdown` with
no time is `in 10m`; `now` has to be typed.

**Tropes:** none. Making and closing a place is not a moral act of itself; what was promised there still is, and a shutdown breaks
nobody's promise for them.

**The law owes:** Title Act: that holding ground includes stopping what is on it, and not what is on ground handed on · Offices Act: the
reboot is the Prime Minister's *for the realm* · Moderation: the constable's one day · Record Act: what others left is theirs. Each goes in with the
build.

**Launch content it changes:** none. The drive's Hartwell is test content.

**The screen.** The browser editor shows a home as a tree of files with a mark on what is not committed and, over it, one line saying what it is
connected to or that it is not. A pack's page has its versions, who said yes to each, what each added, and whether it is up. A
publish is the summary with the changes under it, as it is in the inbox.

## Collisions

- **`title publish` and `title offline`** go; what they did is `startup` and `shutdown`.
- **`reboot`** with nothing named stays the whole game and the Prime Minister's. ⚠ So `shutdown` alone means *here* and `reboot` alone means
  *everything*. `reboot` alone therefore asks, for anybody: *The whole game?*
- **`git`** today is for the engine's own code, and goes on doing that when you stand there; in a home it is the home's.
- **The 75 packs we ship** have no license line, and each needs one (#466).
- **The lounge** is where people are seen out to. Shutting it is shutting the game, and says so.
- **The move to `content/ documents/ source/`** lands before this and is not part of it. What it settled holds here (content-packs.md § *The shape of a pack*): a
  folder is part of the address, for documents too; the last part of a document's file name is its kind; the file holds only the data; the editor asks for the
  folder, the name and the kind.
- **The money build** gives each ground a purse. Until it lands, a new place has none and pays nobody.

## Lens pass

1. **Pedagogy.** Making a place exercises writing and the trades its things belong to; publishing teaches what version control is
   for, with the real words. *Dominant: the author's own trade.* What a place adds to the world is shown as a sum before it is added, which is how
   somebody learns that goods come from somewhere. *(grain)*
2. **Expression.** The ordinary case is words in files and no code. The bespoke case waits for the box. *(invariant: a stranger's place is made
   of the same parts as ours)*
3a. **Immersion.** A closed place is a closed door with a reason on it, and never an error. ⚠ *An item that stops working in the hand* needs a
   line that belongs to the world; ours says *out of order*, which a sword is not. **A gap: each kind of thing may say its own.** *(title)*
3b. **Participation.** Passes the test plainly: strangers can put things in the world that we did not want.
4. **Values.** When to stop something people are enjoying, and whether to say why. Undecidable, and always on the record with a
   name. *(grain)*
5. **Continuity.** The same act for a city, a shop and a sword, in any epoch. *(invariant)*
6. **Economy.** It makes nothing and lets everything be made. What enters is listed first; who pays is the money build's. ⚠ Until then, the
   Prime Minister's yes is the only thing between a stranger and free goods.
7. **Governance.** The pen, everywhere. Where somebody else acts on your ground (a constable), it is named, dated, reasoned and
   ends. *(invariant)*

## Scope

Kernel-led. One mechanism is shared by everything that stands on ground (stopping and starting), so its other users are
driven too: the whole-game reboot is one of the drive's steps. Twenty-six blocking steps. The plan decides the waves.

## Still open (2027-01-01) **[PROPOSED, all of it: the owner has answered none of these]**

Taken one at a time, in this order. Each goes into the sections above when it is answered, and this section goes.

### 1. A pack that reaches onto ground its author does not hold

Today's text refuses the whole publish (the transcript, and step 16). The note under the 2026-12-31 ruling
([pipeline-edge-cases-slate](../slates/platform/pipeline-edge-cases-slate.md) § 19) says the rest installs meanwhile.

| the pack has | what happens |
|---|---|
| a wiki page | goes in under the author's own name, with the rights they have on that page by hand; without them, it is asked for as below |
| a file on ground somebody else holds | the rest goes in, that file waits, and the holder is asked in their inbox; the yes can be taken back |
| a file on the realm's own ground (laws, offices, settings) | refused |

- When the yes comes the file goes in by itself and the author hears. Changed later, it is asked about again.
- ⚠ **Title Act 0.4**: no act yet lets a member read who holds another parcel, and the agreed refusal names the holder (*held by the
  City of Terminus*). *Proposed:* an office, an organization or a city is named; a person is not (*ground somebody else holds*), and the
  request still reaches them. The Act gets that line.

### 2. Which kinds of naming need a yes

The sorting is § 19's. Citing, copying and extending are free; so is pointing at something or buying from it. Eight kinds do something *to* what they name, or in
its name: a way in, a lock, a supply, money, a person, a name, their books, a rule about their ground.

- **All eight are checked in this build**, since this is the build in which somebody who is not us publishes.
- **One request carries them and the files of topic 1**: one thing in the inbox, each line saying what it would do. ⚠ This brings *asking a neighbor for a door* into part
  one, which the split put in part two. The reason: the inbox, the yes and the waiting are the same work, and doing them for files alone builds them twice.
- **Until the yes, that part stands and does not work**, and the author is told which: the door does not open, the pump runs dry, the till refuses.
- **A way in answers for the way back.** When a neighbor puts in a door to your place, your door out to theirs needs no second yes. Without this every first
  place asks twice for one doorway.
- **Left for part two:** a place that says yes to everybody in advance (a square, a dock).

### 3. How shutdown works

The table and its bullets above are proposed as written, with these points to settle:

| point | what is there | proposed |
|---|---|---|
| who may | the table says *whoever holds it, or holds the ground it is part of*; the rule quoted from the owner further down says nobody by holding the ground around it | the owner's rule; the table's words go |
| the bare word | `shutdown` alone stops where you stand, in ten minutes; `reboot` alone asks *The whole game?*. As shipped, `reboot` alone only says when the next one is, to anybody | a bare word never stops anything: both say what is scheduled. `shutdown here` is the ground you stand on, and the whole game is stopped only by naming it |
| limits | not said | the shipped ones: at least a minute unless `now`, at most a week away, and a second time replaces the first |
| being seen out | to the nearest way, else the lounge | the same; somebody signed out inside wakes at the entrance |
| a constable | may close somebody else's place for a day | the same, once: a second day is the court's. ⚠ The Moderation Act lets a moderator put a person out of a place and says nothing of closing one, so it has to be given the power first |
| one kind of thing | every copy stops, in the hand | the same. It is the one part not about a place, so if this build is split it can go by itself |
