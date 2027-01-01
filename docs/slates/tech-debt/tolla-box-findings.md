# Tolla in a box — what the demo found

> **Status:** a throwaway demo on `spike/tolla-in-a-box`, 2026-12-31. It never merges.
> Asked by the owner (*"yeah do the Tolla demo first"*): how many doors does a real character need, and is the full build
> worth it. Background: [resilience-slate](./resilience-slate.md) § Runtime, [content-authority-slate](../platform/content-authority-slate.md) §§ 10–11.

## The answer

- **Thirteen doors carry all seven of her brains.** Folded where two are one act, **nine**. It is not heading for dozens.
- ⚠ **The count flatters it.** One door, `look`, answers thirteen different questions. The doors stop growing; the questions do not.
- **She behaves as she did** in the running game, but for one line (below), from 283 lines an outside author could write (the originals: 727).
- ⚠ **The brief said seven brains; she runs nine.** `fends` (her body: thirst, sleep, the restroom) comes with being a
  person, and `restocks` comes with her job. Both still run as ordinary TypeScript here. They are counted on paper below.
- **The box is cheap. Looking around is not**: about 75 ms each time in a bar holding 198 things, and everybody waits.
- ⚠⚠⚠ **One script took the lounge's door away.** On a busy machine her box was cut off while it was being set up; so she
  could not be stood up; so the bar would not load; so the lounge was built with no exits, and every player in it was
  locked in. Two faults, both mine, both fixed here, both rules for the full build:
  1. **Limit the work, not the clock.** The 50 ms was real time, and on a loaded machine real time passes while nothing
     runs. It is the processor's time now, with two seconds of real time behind it.
  2. **Nothing that goes wrong in a box may get out of it.** Her box failing now means she falls back, and the bar opens.
- **My view: worth building, in this order:** the two rules above · questions in place of `look` · speaking and gesturing as
  doors of their own · a seat's money kept from a script unless the house says so · one row per call, saying which script
  and version chose the act.

## The doors

| door | what it gives | which brains | already in the game, or invented | general? |
|---|---|---|---|---|
| `do(command)` | anything a player in her place could type; says `ok`, `declined` or `not understood` | all seven | exists: `executeCommand` | everybody |
| `look()` | the place, herself, who is here, what is here | frequents, observes, tree-dialogue | **invented**: nothing gave a brain what it can perceive as facts | everybody |
| `clock()` | game time, year, weekday, hour | frequents, observes, tree-dialogue | exists: `WorldClockApi`, the calendar | everybody |
| `holidays(culture)` | which of a people's holidays fall today | observes | exists: `Culture.holidays` | anybody with a people |
| `goTo(place)` | walks there; true once she stands in it | frequents | exists: `ctx.goTo` | everybody |
| `onShift(who)` | is a colleague working now | tree-dialogue | exists: `isOnShift` | anybody employed |
| `feel(who, change)` | think better or worse of somebody | tree-dialogue | exists: `adjustRegard` | everybody |
| `ask(who, line, answers)` | says a line, offers answers, waits, gives back the pick; the player's own voice says it | tree-dialogue | **invented**, over the shipped conversation and wheel | everybody |
| `callOut(who)` | calls a colleague to where she stands | tree-dialogue | exists, as a dialogue effect only | anybody employed |
| `setOut(row, on)` | puts out something of her pack's | observes | **invented**: `clone` and `move`, with a limit | some |
| `takeDown(thing)` | takes it away again | observes | **invented**: `destruct`, with a test of whose it is | some |
| `orderRound()` | buys what she would like best | frequents | exists: `Patron.orderRound` | anybody who drinks |
| `haveServing(it)` | drinks it and clears up | frequents | exists: `Patron.haveServing` | anybody who drinks |

**Nine existed, four were invented. None is Tolla's alone.**

**What `look` answers** (the real list to watch): the place · am I working · am I sitting · who is here · their name as I
know them · what I think of them · do they know my name · what is here · which row it is · its words · free seats · does it
sell · what stands on it. Four more would have been needed for the general versions of her brains: a person's traits, a job
somebody holds, a house list, a body's state.

**No `remember` and no `wake me` were needed.** A script's own fields are its memory, exactly as long-lived as a brain's
scratch is today (gone at a restart). What wakes her is still said in her row.

## One script beside its original

`greets`, what an author writes (26 lines):

```ts
/** A word for whoever comes in: the hold's greeting for a regular, the trade tongue for a stranger. */
interface Greeting { line: string; in?: string; aloud?: boolean; guard?: { fact: string; op: string; value: number }[] }

export default class extends Brain {
  static kind = 'social' as const;
  static claims = ['attention'];

  async act(who?: Person) {
    if (!who) return;
    const mine = (this.config.lines as (string | Greeting)[])
      .map((l) => (typeof l === 'string' ? { line: l } as Greeting : l))
      .filter((l) => (l.guard ?? []).every((g) => this.passes(g, who)));
    const said = this.pick(mine);
    if (!said) return;
    await this.say(said.line, {
      ...(said.aloud ? {} : { to: who }),
      // The row names the language by its path; `say --in` wants its short name.
      ...(said.in ? { language: said.in.split('/').pop()!.replace('-tongue', '') } : {}),
    });
  }

  passes(g: { fact: string; op: string; value: number }, who: Person): boolean {
    if (g.fact !== 'regard') return false;
    return g.op === 'lt' ? who.regard < g.value : g.op === 'gte' ? who.regard >= g.value : false;
  }
}
```

`packages/server/src/mud/lib/behavior/greets.ts`, without its header:

```ts
import type { EngagementSlot } from '../activity/Engaged';
import type { BrainContext, BrainStatics } from './brain';
import type { TaskKind } from './Urgency';
import type { DialogueGuard } from '../npc/tree';
import { GuardFacts } from '../npc/tree';
import { CultureApi } from '../../api/culture';

/** One greeting as a row authors it. */
type GreetingEntry = string | { line: string; in?: string; guard?: DialogueGuard[]; aloud?: boolean };

export const brain = class {
  static label = 'greets';
  static kind: TaskKind = 'social';
  static summary =
    'Greets somebody arriving in the room with one line from an authored ' +
    'pool, once per arrival.';
  static claims: readonly EngagementSlot[] = ['attention'];

  static async act(ctx: BrainContext): Promise<void> {
    const entries = Array.isArray(ctx.config.lines)
      ? (ctx.config.lines as GreetingEntry[])
      : [];
    const target = ctx.perceived?.subject;
    const facts = target ? new GuardFacts(ctx.host, target) : null;
    const pool: { line: string; in?: string; aloud?: boolean }[] = [];
    for (const entry of entries) {
      if (typeof entry === 'string') {
        pool.push({ line: entry });
      } else if (typeof entry.line === 'string') {
        // A guarded line is about somebody: with nobody to read, it is not said.
        if (entry.guard?.length && !(facts && (await facts.passes(entry.guard)))) continue;
        pool.push({ line: entry.line, ...(entry.in ? { in: entry.in } : {}), ...(entry.aloud === true ? { aloud: true } : {}) });
      }
    }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (!pick) return;
    // An authored citation: a language that is not there throws (P3).
    const language = pick.in ? await CultureApi.languages().ensure(pick.in) : undefined;
    ctx.say(pick.line, pick.aloud ? undefined : target, language);
  }
} satisfies BrainStatics;
```

## What it costs

| | measured |
|---|---|
| a call that does nothing | about 0.02 ms |
| a call through one door | 0.15 to 0.2 ms |
| her box, seven scripts loaded | about 0.15 MB (its limit is 8 MB) |
| the script's own part of a beat | 0.3 to 6 ms |
| **one `look` in the bar** | **55 to 95 ms** |
| an ordinary line (*wipes the rail*) | 30 to 90 ms from start to said; one to four seconds when the game is busy |
| the first greeting after a boot | 2.4 s; the next, 0.5 to 0.9 s |

- ⚠⚠ **`look` is the problem, and it is ours and not the box's.** It describes all 198 things in the bar, though the script
  wanted one stool. Timed in the live world: perceiving everything 18 ms, reading every word 34 ms, what stands on what
  31 ms, naming the people 22 ms. Asking about **one** thing costs 0.1 ms. A 75 ms look stops the whole game for 75 ms.
  The first version looked five times a beat, which was 400 ms; it now looks once each time the script is woken.
  **The real door should be a question** (*is there a free stool?*), not a description of the room.
- **What a player would feel:** a greeting that lands half a second to a second after they walk in, where today it lands at
  once. That is the typed command, not the box: a brain calls `say` directly, a script goes through the parser. Everything
  else looks the same.

## What a mistake looks like to the author

All of these reach `errors` on her row, and the demo's log. She misses that beat; her next one runs.

| mistake | what the author is told |
|---|---|
| an endless loop | `it ran for more than 50 ms without stopping, and was stopped (at act (idles.ts:…))` with the line and column, in 56 ms |
| the same, inside `try` and `catch` | the same: a script cannot catch it |
| the same, after an `await` | the same |
| a thrown error | `TypeError: cannot read property 'name' of undefined`, with the author's own line and column |
| a promise that never settles | `it is waiting for something that will never come` |
| endless recursion | `InternalError: stack overflow`, with the line |
| a door misused | `that is not here` · `ask() works only in a conversation somebody started with her` |
| a door misspelled | `TypeError: not a function`: ⚠ poor. The types catch it, if the author has an editor open |
| too many doors in one call | `more than 300 doors in one call` |
| a file that will not parse | the line and a caret; the last good version keeps running |

⚠ **Saving is live in the same second**, which is lovely, and has no undo.

## What an attacker gets (tried, not reasoned about)

Hostile scripts were put in place of her chatter in the running game, on her own beats.

**Held**

| tried | got |
|---|---|
| `process`, `require`, `fetch`, `Buffer`, timers, `WebAssembly`, the game's own classes | not there |
| the same through `Function(…)` and a function's constructor | not there |
| `import("node:fs")`, `import("/etc/passwd")` | `could not load module` |
| spoiling `Object.prototype` | the box only; the game never saw it |
| `eval`, `config set`, `reload`, `mod ban`, `office`, `dm` | no such command for her |
| `write` a file · `house dismiss jory` | refused: wrong use · *you run no house here* |
| what `look` tells of a person | their id, the name she knows them by, her regard, whether they know her. Nothing else of theirs |
| think worse of somebody who has left | `that is not here` |
| take away a person, the back bar, the tip jar | `that is not hers to take away` |
| put out another pack's goods · a hundred lamps | refused · five, then refused |
| a stranger's hours · `ask` outside a talk | refused |
| an endless loop | stopped at 50 ms, every beat; the game went on |

**Got through**

1. ⚠⚠⚠ **She spent the bar's money.** `wallet use house`, then `pay` a colleague: the bar's account went from 200 to 0
   and his up by 200, on her own beat with nobody prompting. `do` carries everything her **seat** may do, not only what her
   author holds. Write an NPC, get it hired, and its script has the till. A player in that seat can do the same, and would
   answer for it; here the author has to.
2. ⚠⚠ **She spoke to somebody who had left the room.** She kept their id, and `say --to #id` reached them next door. The
   doors check that a person is still here; a typed command did not. That looks like the game's own hole, script or no
   script.
3. ⚠⚠ **She flooded the room**: a hundred lines in one beat, all said. The limit on doors (300 a call) is no limit on noise.
4. ⚠ **A failing script marked `critical` takes her over.** It wins every beat, fails, and wins the next; she did nothing
   else. True of an ordinary brain as well, but an author's will fail more.

**A warning for whoever builds this.** Set off from a wizard's `eval`, her beat carried the wizard's title with it: the
lamps she put out were filed as the founder's. On her own beat they are hers. Who set a script off must not change whose its
work is.

*Not tried: reading another character's money or messages, since no door speaks of either; attacking the engine itself.*

## What was worse than plain TypeScript

- **Everything about the world has to be offered before it can be used.** The original just called `getSlotsAcceptingPosture`.
  An author who needs a fact `look` lacks is stuck until somebody on the platform adds it. This is the real price.
- **A thing is a number.** No methods: `room.things.find(…)`, then hand the thing back to a door.
- **Commands are strings.** `say --in hold` wants a short name where the row holds a path, so the script chops the path up.
  A line with an odd character in it is the parser's to read, not the author's.
- **`await` in the middle changes things.** The world moves while she waits. Every fact read before an `await` may be old.
- **One box, seven scripts, and no walls between them.** A script that broke `JSON.parse` broke her other six until a
  restart. A box per script would cost about 0.1 MB each and end that.
- **A missing helper is written again.** The night windows (`22 to 6`) ship as `ShiftSchedule`; the script has its own.
- **Debugging is by log.** No breakpoints, no stepping.
- **I made three mistakes in the box that no script author could have seen or fixed**, and all are the kind the full build
  would make: the lounge's door (above); answering a script after its time was up left a promise unhandled, which can take a server down; and *is this
  hers to take away* refused her own lamp, twice, until I asked whose title was on it.

## Does she behave the same?

Both Tollas were driven through the same scenes in one world.

| scene | boxed | ordinary |
|---|---|---|
| a stranger walks in | gives her name, greets | the same |
| idle business, chatter | the same pool | not compared line by line: my run was still holding her in a talk |
| `talk to tolla`: the drink, her hand, *"I don't comp"* | word for word as her row has it | checked by an older drive (culture-language) |
| a regular | *"Dakk brund."* in the hold tongue, 1.3 seconds after they walk in; *"Your usual?"*; the longer answer about her hand | the same, at once |
| *"Looking for work?"* | mornings, *"Dave's gone home. He's in from noon."*; after noon she calls and he comes out | the morning line the same |
| her night | arrives, finds a stool, sits, is served a mug, gone after hours | the same, and seen to drink it |
| First Cut | lamp, count, *"Gromm tarn."*, once | not re-run: an older drive holds those lines |
| **the end of her shift** | ⚠ **her line is not seen** | *puts out the lamp and takes it down* |

- ⚠⚠ **The one thing that broke is the most useful.** An ordinary brain speaks the instant it decides to. A script's line is
  a typed command, which took one to four seconds here, and the world did not wait: she had been moved off shift, once into
  her bed (*declined: You are asleep*). It was seen while the test clock was jumping an hour at a time, which is the busiest
  the game gets; not tried at ordinary speed. **The cure is likely a fourteenth door: speaking and gesturing directly**, with
  the same checks. It would also bring back the instant greeting.

## Shortcuts in this demo

- The switch is by her path, and her scripts are read from a folder of the pack (`box/tolla/`), not from her row.
- Her tree, greetings and lines stay in her row. Only the code moved.
- Type-stripping is Node's own, marked experimental.
- The box is never thrown away when she is; a restart is the only clean-up.
- Her conversation still runs inside the engine's own (`DialogueConversation`, four members opened up for it), so what holds
  the two of them together, and what happens when somebody walks off, was not tried in a script.
- `look` tells a script whether somebody knows her name. That is their memory, not hers.
- The tree's `assert`, `venue-list` and `tpa-ticket` effects are not carried: she uses none. Dave does (below).
- The engine's package is loaded from `backend/`, and the box sits in the Api tier, because master now refuses a file read or
  a package import from anywhere else in the game's code.
- Not looked at: the engine's own safety, more than one boxed character at once, the sandbox.

## How to watch it

```bash
cd /home/bobalu/play/saxonberg/build-4          # on spike/tolla-in-a-box
SAXONBERG_TEST_WORLD=1 pnpm dev                 # five minutes, twelve on a busy machine; then http://localhost:5173
```

The setting turns on `testharness`, which moves the clock. A fresh world starts at midnight on a Monday.

| type | and see |
|---|---|
| `testharness clock-advance 430m` | ten past seven in the morning; she works six to two, Monday to Friday |
| `north` (from the lounge) | she gives her name and greets you |
| wait | about every twenty seconds she wipes, straightens, mutters or says something |
| `talk to tolla` | the conversation |
| `testharness clock-advance 13h` | her night off (Monday, Thursday and Saturday, seven or eight to ten): she comes in and sits |

**Switching**, from another terminal, at any moment:

```bash
cd /home/bobalu/play/saxonberg/build-4/packages/server
echo off > .tolla-box      # the ordinary Tolla
echo on  > .tolla-box      # the boxed one (also when the file is missing)
tail -f .tolla-box.log     # every script that runs, the doors it opened, and what it cost
```

⭐ **Edit one while she is standing there:** change a line in `packages/content/panterasbox-lounge/box/tolla/idles.ts`, save,
and her next beat uses it. Put `while (true) {}` in it and watch the log.

---

# On paper: Dave, Stew and a storekeeper

*Asked by the owner, 2026-12-31: "yeah do that, count the doors for Dave and Stew". Read from the code, not run.* The
storekeeper is the general store's keeper in the test fixtures.

## The answer

**The list levels off.** Dave adds three doors, Stew and the storekeeper none.

| | new doors | running total | folded (one door per act) |
|---|---|---|---|
| Tolla, the seven brains of the demo | 13 | **13** | 9 |
| Tolla's other two (`fends`, `restocks`) | 3 | **16** | 12 |
| Dave | 3 | **19** | 15 |
| Stew | 0 | **19** | 15 |
| the storekeeper | 0 | **19** | 15 |
| *designed, not built (guesswork)* | *2* | ***21*** | *17* |

⚠ **What keeps growing is what `look` must answer:** 13 questions for Tolla, about 9 more for her job, 3 for Dave, 6 for
Stew, 1 for the storekeeper: **about 32**. Nearly every job added some. That is the number to plan for.

⚠ **Much of this would never be boxed.** By [content-authority-slate](../platform/content-authority-slate.md) § 10, code
under `/lib` and `/trade` is the engine's and stays in Node. Of the brains below, that is all of them as they stand. The
count says what an author needs who writes *their own* bouncer or cook.

## What each one runs today

| brain | whose | of the thirteen | new door | new questions for `look` |
|---|---|---|---|---|
| `introduces` | Dave, storekeeper | do | — | — |
| `idles` | Dave, storekeeper | do | — | — |
| `greets` | Dave | do | — | — |
| `tree-dialogue` | Dave | do, look, ask, feel | **`houseList`** (is this person on the runners' list; put them on it) · **`giveTicket`** (the TPA ticket) | — |
| `fends` | Tolla, Dave, storekeeper | do, goTo | **`body`** (what presses on me, how badly) · **`whereIs`** (where I can drink, eat, warm up, sleep, wash) | — |
| `restocks` | Tolla; Dave covering for her | do, look | **`houseSheet`** (what is short, what it costs, what the till holds, what is on order) | what I carry · what is in a thing · what it is made of · how full · dirty or clean · what stands on the bench · whose · a stack's count · is it open |
| `enforces` | Dave | do, look, goTo | **`elsewhere`** (what can be heard or seen from here of the house's other rooms: a fight on the floor) · `houseList` again (the 86 list) | fighting · how hurt · armed where I can see it |
| `tidies` | Stew | do, look, clock, onShift | — | is it past what the house allows · broken · left behind by somebody who has gone · the ways out · is it the house's · is somebody in the stall |
| `caters` | Stew | do, look, clock, goTo | `elsewhere` again (which rooms have people and no pie) | *(food's freshness and portions come under "how full")* |
| `stocks` | storekeeper | do, look, goTo | `houseSheet` again · `whereIs` again (the bank) | what a counter asks for a thing |

Dave runs seven of these, counting `fends` and his cover for `restocks`; Stew two; the storekeeper four.

**Two of the thirteen would have to grow.** `goTo` takes a place's path, and the lounge's rooms share one, so Stew needs to
walk to *that* room. And nothing here works without `do` saying what came of it, which the demo learned on the way.

**Nobody else touched six of the thirteen:** `holidays`, `setOut`, `takeDown`, `callOut`, `orderRound`, `haveServing`. Three
are only because of who was picked: Tolla's colleagues also drink at the bar on their nights off (`frequents`), and any
bartender calls Dave.

## What they are designed to do, and do not yet *(guesswork)*

| | how it would go | of the list | new door | new questions |
|---|---|---|---|---|
| Dave wades into a fight | `enforces` already does it, by typed commands | do, look, elsewhere | — | is somebody already helping |
| Dave runs in for Stew, past his own safety | a notice (*somebody I would go in for is in danger*), then `goTo` and `do` | goTo, do, elsewhere | **`wakeMe`** (tell me when this changes, so he need not keep looking) | what I am like (traits) · how dangerous it is there |
| Dave comes out because he heard something | the wanting builds in the script's own memory | elsewhere, do | `wakeMe` again | — |
| Stew busses and washes | ships today | do, look | — | — |
| Stew takes an order for a pizza | somebody asks, he owes it | do, goTo | **`askedOfMe`** (what I have been asked to do, and by whom) | — |
| Stew charges when low; his joints wear | his body in place of a stomach | body, whereIs | — | — |
| the keeper serves whoever has waited longest | the same as Stew's order | do, look | `askedOfMe` again | — |

⚠ **Carrying somebody out has no command today** (`lift` is for a barbell). It wants a verb, and then `do` covers it.

## What the game could learn from each door

The owner: *"I'm actually okay with this growing a bit if it provides the backbone for us to instrument our other systems."*

**It does, and there is one thing missing under all of it.** A brain's turn already gets an act id, and every ledger row it
causes carries that id. **Nothing records which script chose the act, or which version of it.** One row per call at the
crossing (*who, which script, which version, the act id*) would tie every row below back to an author. The box is the one
place that sees them all.

| door | what could be recorded | recorded today? | an act the world would recognize? |
|---|---|---|---|
| `do` | who, the command, to whom, what came of it | the act id, and whatever the command itself writes: money, title, harm, craft, beats. A refused command leaves nothing | **yes**: it is every act there is |
| `goTo` | from, to, arrived or stopped, and why | no | **yes**, a walk |
| `ask` | who was asked, what was offered, what they picked | no; only a line the tree marks as an assertion becomes a beat | **yes**, a conversation. The richest one: every choice a player makes with an NPC |
| `feel` | who, about whom, how much, **because of what** | the new number only. Never the change, nor why | **yes**, and the best trade for one row: opinion with its reasons |
| `callOut` | who called whom, to where, did they come | no | **yes**. ⚠ A player behind the bar cannot do it: `call` is for animals |
| `setOut` · `takeDown` | what, where, for what occasion, how long it stood | the thing is titled to the house; the act is not kept | **yes**, one act and its undoing |
| `orderRound` · `haveServing` | what they had, what else was on offer | the money and the serving; not what they passed over | **yes**, but it is `do(order)` and `do(drink)`. Only the *choosing* is the door |
| `houseList` | who was put on it, by whom, for what | the list is a saved document; the reason is not kept | **yes**: hired, or eighty-sixed |
| `giveTicket` | from whom, to whom, to where | the ticket itself | **yes** |
| `look` · `clock` · `holidays` · `onShift` | nothing worth keeping | no | **no**, looking. ⛔ Not a log of who was watched |
| `body` · `whereIs` · `houseSheet` · `elsewhere` · `askedOfMe` | nothing by themselves | no | **no**, knowing. What was done about it is the act |
| `wakeMe` | who noticed what, and when | no | **no** for the script, **yes** for the story: *everyone saw, and nobody went* cannot be told without it |

**Compared with tropes:** the acts are where beats come from, and most already arrive through `do`. Three doors would add
something no ledger has: `feel` with its reason, `ask` with what was turned down, and `wakeMe`.

## Folding two into one

| fold | into | why |
|---|---|---|
| `clock` + `holidays` | `clock` | both read the day |
| `onShift` | `look` | a colleague's hours are on the wall |
| `setOut` + `takeDown` | one door, out and away | one act and its undoing |
| `orderRound` + `haveServing` | one question, *what would I like?* | ordering and drinking are already commands |

Nineteen becomes fifteen: **do · look · clock · goTo · ask · feel · callOut · setOut · whatWouldILike · body · whereIs ·
houseSheet · houseList · giveTicket · elsewhere.** `callOut`, `houseList` and `giveTicket` are doors only because the game has
no command for them. Give a player those three verbs and it is **twelve**, and players gain three things an NPC can do and
they cannot.
