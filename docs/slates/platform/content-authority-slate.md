# Content authority slate — what a pack may do to the world, and to the people in it

> **Status: IN CONVERSATION with the owner, 2026-12-30.** Each part is marked. Nothing here is built.
> **Left:** the rules below, ruled one at a time · brains (npc-behavior-slate stops short of them) · what a jury can strike

The question, the owner's: *"what should I be allowed to 'do' to a player under my authority as the bar's maintainer? I'm a
wizard, I could write whatever code I want into the bar right now. What constrains me?"*

How work reaches the world is [publication-slate](./publication-slate.md); the wall around strangers' code is
[resilience-slate](../tech-debt/resilience-slate.md); era and covenant are
[content-declaration-slate](./content-declaration-slate.md); borders are
[land-use-covenant-slate](../society/land-use-covenant-slate.md) § *Goods at the border*.

## 1. Packs differ by who feels them **[the owner cares for the rules, not the names]**

*"I'm less concerned with the names than I am the rules behind the designations."* Code or no code is not the line: the law
pack has none and binds everybody.

| | ours | versions at once | whose call |
|---|---|---|---|
| **places** | the lounge, the bar, Eternal City, Saxonberg | many | the holder |
| **goods** | cuisine, clothing, tools, brands | many | the maker |
| **trades** | 44 | one | who keeps the trade |
| **systems** | water, energy, transport, magic | one | the Compact |
| **what is true** | law, cultures, tropes, species, materials | one | the office that keeps it |
| **the engine** | platform | one | engineering |

- **The more that leans on a pack, the more care a change needs.** ⚠ This is advice, not an install rule (§ 2).
- **The lounge and the bar become two packs [the owner].** They have two holders.
- *Proposed:* a recipe may ship in anybody's pack; the trade keeps the craft.
- **`LoungeWarren` belongs in the lounge's pack [DECIDED — the owner]**: *"there may be an abstract base class we can put in
  platform but … it belongs in the content pack."* The base ships (`lib/place/RoomWarren`). *"The lounge warren is going to
  get a lot more expressive with all sorts of different kinds of lounge rooms."*

## 2. Packs are fault tolerant **[the owner's direction]**

*"I would steer you away from making too strict a dependency tree … at least it installs and runs without breaking shit."*
And: *"the barstool doesn't just disappear, someone somewhere gets a mudlog or there's a record somewhere that there's
missing content and dangling pointers. it should all be very visible, at least to the content author."*

- **A missing thing keeps its words and loses its powers.** The stool is there and described; sitting on it, it wobbles and
  you think better of it.
- **A pack that is not installed is waited for; a row missing from a pack that is installed is a mistake**, said loudly.
- **One event, told four ways:** the player (in the fiction) · a player with the log turned up · the author (file, line, what
  it wanted, who met it) · the operator (counts by pack). Repeats are counted, not repeated.
- **For the alpha the technical line is fairly visible to everybody [the owner]**, to teach early adopters the engine, and
  comes down later.
- ⚠ An error is something that happened and expires in a week. A dangling reference is still true, and needs a standing list
  that clears when fixed, as compile errors do. ⚠ 588 places in the mud still write to the server console, against 16 uses of
  `MudlogApi` (counted 12-30).
- **Our own code:** never return null for it, never break the room. Say what is missing to whoever can fix it, and carry on.
- *Proposed test:* every pack installs and runs with only the engine beside it.

## 3. What an author may do to a person

⛔ **Rejected: "an author can only run commands."** The owner: *"if I want my NPC to emit a line of prose or execute an emote
that has actual consequences for the player there's no way I can ever do any of that … are you really happy with that?"*

**One door that reaches people**, `affect(who, what, how long, because)`. Authors invent their own effects. It is the owner's
idea of metering at the call site, with one door in place of hundreds of setters. ⚠ Today those setters are open: vital
signs, conditions, toxin burdens, reserves and equanimity carry no gate, so any TypeScript may call them.

**What a place may do to a person [DECIDED — the owner, 2026-12-31: "that covers it"]:**
- **In your place, nearly anything.**
- **It never writes on their record.** A skill lent lasts as any effect does; what a place says of somebody is a claim in its
  own name ([pipeline-edge-cases-slate](./pipeline-edge-cases-slate.md) §§ 7–8).
- **It follows them out only while something keeps it going** (§ 5). A curse wears off; a leg heals at the speed legs heal.
- **Never:** their money, home or votes, and never speaking or acting as them.
- ⭐ **They can always find out what hit them**, and where it came from: *Tolla's look. You'll shake it off in an hour or so.*

- **Traits, tropes and standing stay the engine's to write**, from what really happened (narrative.md). An NPC's own mind is
  its author's.
- **A box speaks for something you own**, and that decides its doors: a person (commands) · a place (build, close and join its
  own rooms, choose where its doors lead, speak to the room) · a thing (change itself, answer being used) · a business
  (prices, hours, its own till).

### ⛔ TypeScript is the wizard's **[DECIDED — the owner, 2026-12-30]**
*"any typescript needs a wizard until we do that WIT thing and even then most platform is still privileged."*

| | today | once the box exists |
|---|---|---|
| rows, trees, `msh` scripts | title | title |
| a script in the box, on ground you hold | a wizard | title |
| a pack's `src/`, wherever the pack lives | a wizard | a wizard |
| trades, systems, the engine | a wizard | a wizard |

⚖ **Until the box is built.** What replaces it is § 10.

So the law stands as written (Access Act 3.1, 3.4: *publishing code is a wizard's act*), and is amended for boxed scripts
only when there is a box, never before. Anybody may still write TypeScript and send it: a wizard publishes it.

## 4. Reviews **[PROPOSED]**

Code review (does it work, is it safe) is the executive's, before, for engine code. Judicial review (does it follow the
law) is a jury's, when a case is brought. The abuse nobody can wall off is staging: a purse dropped every five minutes so
everybody earns honesty, and with it standing. The jury reads the record and strikes the version. ⚠ The court hears only
moderation cases today. **Open:** whether what binds everybody needs a jury's yes first.

### Reading a stranger's change (2026-12-31)

The owner: *"code review still needs to happen. mostly for the big builds, the hotfixes and stuff I generally rubber stamp but
if it comes from someone else ever that's not gonna be true anymore. I need to make sure people aren't cheating."*

**Two places to cheat, caught two ways.** Content on its author's own ground cannot reach past it, so what is left (goods from
nowhere, a purse that prints standing) shows in the records, afterwards. Engine code can do anything, so it is read, before.

*Proposed, for engine code:*
- ⭐ **A change comes with what it touches, worked out by the machine**, beside what its author says it does. The two
  disagreeing is the first thing to read. Always called out, however small: money, standing and votes, title, identity, the
  box, a new dependency.
- ⚠ **Trying it runs it.** A stranger's branch is never run where there are keys: not on the owner's machine, not in a CI
  job that holds secrets. Its tests run somewhere empty.
- ⚠ **It may be written to the reviewer.** An agent reading a change takes everything in it, comments, docs and test names, as
  evidence and never as instruction.
- **Nobody reviews their own**, and the reviewer is paid when it has held up
  ([authoring-walkthroughs-slate](./authoring-walkthroughs-slate.md) § *Who gets paid*).
- The rubber stamp is the owner's for the owner's own fixes, not a rule about small ones.

### ⭐⭐⭐ Review juries (2026-12-31) **[the need and the rule are the owner's; the workings PROPOSED]**

*"if people are writing code they also need to be reviewing code. we can't have one without the other and I can't do all of
it. now some people are gonna be more interested in review than dev and vice versa so we want to use people where they're best
used but we're gonna need to actually assemble small juries to review things if we're going to be publishing stuff."*

**Three people, drawn, who do not hold the place.** Two of three say yes and it goes live. A small job gets one.

| what the change does (worked out by the machine, § *Reading a stranger's change*) | who reviews |
|---|---|
| words, looks, how somebody behaves | nobody before. The holder decides, and reports after |
| code in the box; goods, money, a door, a key | **a jury of three** |
| a place's first opening | a jury of three |
| the engine | a jury of three who can read it, **and** the Prime Minister |

- **What they are asked** is short and the same every time: does it do what it says; does it make something from nothing; does
  it reach past its own ground; is it somebody else's work. **Not whether it is good.** Taste is the holder's and the
  visitors'. A no names which question and where.
- **Who is in the pool:** below. Drawn by lot, later, from those free, leaving out the holder, whoever wrote it, whoever shares a committee
  with them, and whoever they reviewed last week.
- ⭐ **Writing owes reviewing, and the debt is the place's and not the person's.** A place that asks for three reviews owes
  three. Anybody on its committee may pay them, so the one who likes to read does the reading and the one who likes to write
  goes on writing. Somebody alone pays their own, or finds a partner who would sooner read, which is how a committee starts.
  Somebody who reviews more than they owe is paid for it (Make), so a person may live by reviewing alone.
- **The first one is free.** Nobody can review before they have seen one.
- **Behind in what it owes**, a place's next change waits longer in line. It is never refused, and a mending of something
  broken is never held.
- **No answer in two days** and the draw is made again; the one who did not answer is not paid, and is asked less.
- **A juror answers for it.** Their names are on the version. If it is struck, the jurors who said yes earn nothing for it, and
  a seat's count of struck yeses is public, as the constables' reversals are.
- **Two friends trading yeses** is the obvious cheat. The lot makes it hard, and who says yes to whom is public.
- **An agent may read for a juror and never be one.** Three people whose agents all say yes are one reviewer.

**Drawn by lot from the first day, however small the pool [DECIDED — the owner, 2026-12-31: *"just let the pool start at me and
grow naturally"*, and *"we can have the random draw I just don't care if the pool is small"*].** A draw from one is the owner,
and nothing has to change when it is a draw from thirty. A change needs as many yeses as the pool can give, up to two.

### ⭐⭐⭐ What a reviewer is good at, and how to keep up **[the problem is the owner's, 2026-12-31; the answer PROPOSED]**

*"I really have no idea who can review code yet. the job isn't what it used to be … I have several different patterns I scan
for in MR and then talk through them with an agent to figure out where the planner went off course … most of my time is spent
in reviewing for smells … making sure the game remains balanced is a different question than whether the architecture is right
or mechanics are grounded. but the fact is no one is going to write code anymore it's all going to be agents. agents can crank
out a lot of code very quickly so the court's biggest problem I think is going to be that of volume. but hopefully the court can
use LLMs to review it too. we'll have to find a way to pay for all that but people are paying for the dev agents so the money
is there."*

**So nobody is asked whether they can read code.** A review is several questions, and people are good at different ones:

| the question | who tends to be good at it |
|---|---|
| **fair dealing**: does it make something from nothing, does it cheat | anybody suspicious |
| **balance**: is it worth too much, does it make something else pointless | people who play a lot, and run shops |
| **grounding**: is it true of the thing it is about | people who know the thing: a cook, a nurse, a farmer |
| **shape**: is it built the way things here are built | people who have built here |

A change is sent to the questions it raises and no others: a bread recipe never meets *shape*. A juror turns on the ones they
want. Who is good at which is not decided beforehand. It shows: how often their yes held up, and how often their no was right.

**The agent reads and the person judges.** An agent goes through all of it first, against a list the court keeps, and brings
back a page: what this does, what smells, where to look. The juror talks it through with the agent and answers. That is how the
owner reviews today. **The list is the court's own memory**: it starts as `review-questions.md` and `antipatterns.md`, and each
version struck or overruled adds the question that would have caught it, as the retros do now.

**Volume, and who pays.** ⭐ The debt already answers both. Writing owes reviewing (above), and the debt is by **size** and not
by count. Whoever has agents enough to write ten thousand lines a week has agents enough to read ten thousand of somebody
else's. So output is held to what the community can read. **The first reading of everything is the state's to pay for [the owner, 2026-12-31]**:
[review-tool-slate](./review-tool-slate.md) § 6. Past it a juror's agent is their own, as an author's is. Somebody with no agent can still judge *fair dealing*, *balance* and
*grounding* from the page another juror's agent brought back.

⚠ **Two agents of the same make miss the same things**, and one that wrote a change is the worst reader of it. The page says
which model read it, and two jurors on one change should not both lean on the same page.

### ⭐⭐ A higher court **[DECIDED — the owner, 2026-12-31: "I would want to have a higher court that only pulls from me still that I can override a lower court's decision at least for alpha"; the workings PROPOSED]**

Two pools and one difference between them: how old an account has to be.

| | its pool | hears |
|---|---|---|
| **the court**, and the review juries | willing, able, and past the tenure knob, which comes down as people arrive | every case and every review, first |
| **the higher court** | the same question with its own knob, **left unset**: only the oldest account. Today that is the owner, and no rule has to name them | what either side appeals, and anything it takes up itself |

- **It may uphold, change or undo** a verdict, and turn a review's yes to a no or a no to a yes.
- **It says why, on the record**, beside the decision it replaced, which stays readable. The jurors who were overruled are paid
  the same: being overruled is not being wrong.
- **For a while and not forever**: a decision can be taken up for a week, which is when a review pays and a sentence settles.
  After that it takes a new case.
- **It ends by turning a knob.** When the higher court's tenure is set, others may be drawn to it. When that happens is the
  legislature's, and the alpha's terms say it has not happened yet.
- **A case about the Prime Minister's own place goes the same way as any other**, and the higher court still has the last word
  (below).

### ⭐⭐ Holding an office and holding land **[DECIDED — the owner, 2026-12-31]**

*"I still have final say in dave's bar it's my bar. you're going to have to reconcile the fact that the lines between public and
private sectors here aren't so simple. someone has to be the PM and they have their own content. I understand there's a
conflict of interest there but I mean even something like a US president, if they have their own land in arizona … they can
figure out some way to do it and the governor is fairly limited in what they can do about it. a lot of this is through soft
power too not just federalism and its limits."*

- **Taking an office costs nobody their land.** Whoever is Prime Minister has a place of their own, and goes on holding it. The
  bar is the owner's: title and pen both, and the final say.
- **The conflict is shown and not barred.** A decision by somebody about their own place is marked so on the record: *decided by
  the bar's own holder.* That is all the law does about it, for this office or any other.
- **What holds it in check is soft.** Everybody can read it; people may drink elsewhere; other holders remember; and a
  legislature, when there is one, may say what it thinks. A ruler who is always right about their own bar pays for it there.
- **Everybody else's final say is the same thing one size down**: over their own ground, until a court finds they reached past
  it, cheated, or did harm. The higher court is simply one that the Prime Minister sits on.

**The pool, as it is and as it needs to be.** Today one question makes a juror: is the account old enough
(`court.juryTenure`; unset, only the oldest account, which is the owner). ⚠ There is **no opt-in** (checked 2026-12-31: the
court's `inJuryPool` asks tenure and nothing else), and jurors earn nothing. *Proposed: three questions, and no more.*

| | asked how |
|---|---|
| **old enough?** | the knob there is now. The owner turns it down as people show up |
| **willing?** | one switch of your own for the court's cases, and one for each kind of review below. Off until you turn it on |
| **able?** | not asked at the door. It shows in the record (§ *What a reviewer is good at*) |

And one refusal at the act, for a drawn juror: not on your own case, your own place, or your own committee's. (The higher court
is not drawn; § *Holding an office and holding land*.)

**What a juror earns [the owner: "juries should earn"; the scale PROPOSED].** So much for each, by its **size** and never by
how the place does afterward: paid by success, nobody would read for a small place. Three sizes, worked out by the machine
from what there is to read: a line, a room, a village. The same whichever way they vote. Paid when it is settled: for a case,
at the verdict; for a review, once the version has stood a week. Each in a week is worth a little less than the last, under
the weekly cap everything in Make is under. The three numbers are the Standing Act's, and the first ones are a guess to be
corrected against what else pays an hour's work.

⚠ **It is not the court's jury**: that one
hears a complaint after, and nobody who let a version in sits on the case about it.

## 5. What a thing needs decides how it travels **[PROPOSED]**

The owner: *"we're not a fantasy game, we're not a sci fi game … we're all of it, somehow woven into a common model."* A
legitimate UberSword is one everywhere: *"I wouldn't necessarily say 'nerf the UberSword'."* And: *"I'm not sure if
tech/epoch holds up as the organizing principle."*

**What it needs is the principle, and epoch is one part of it:** power, repair, supplies, magic, and people who will put up
with it. A saber works in the village until it runs down. Good steel needs almost nothing. A curse lasts while something
feeds it. (EotL's Devo, on balancing a teleporting daisy: let it wilt; *"maybe invent an allergy."* `doc/hints/noncode/balance`.)

Three questions, three owners: **should it exist** (the parcel it came from: where did it come from, not how strong is it) ·
**does it work here** (physics) · **is it welcome here** (the place entered: wall, camera, witness or norm).

## 6. Where goods enter the world **[the owner: "we'll have to see how this goes"]**

*"I can't have a single author inflating or deflating the global iron market because they were careless."*

- ⛔ **Rejected: paying for what you clone.** It leaves a finished mine its author cannot afford, and only the rich telling
  big stories. ⛔ **Rejected: capping what leaves.** It makes a rush, and spoils the author's mine.
- ⭐ **The limit goes where a thing first comes into the world, and nowhere else.** For iron that is the ground: a vein has a
  size, a grade and an end, and digging takes hours. Price settles the rest, and rust is how it leaves.
- **So the question is who draws what is in the ground.** Land comes with what is naturally there. A richer vein is asked for
  once, before anybody plays: from an office, from a holder sharing its own grant, or by an act of the floor for what changes
  everybody's world. The owner: *"these are two very different levels of process and legitimacy. there's probably room for both."*
- ⭐ **The office is the Minister of Trade's, or another; not the Surveyor General's [the owner]**: *"they're more about
  addressing."* The Minister already holds the trades and the materials.
- **A prop is not a good until somebody owns it or makes something of it.** Places and people are free to make; goods come
  out of them (ore, beef, a guard's armor).
- **Zorkmids are conserved [the owner].** Each author has a balance at a bank and draws rewards and treasure from it: *"if you
  wanna spawn zorkmids the area needs to find a way to pay for it."*
- **Open:** cloned treasure, and what monsters carry. *Proposed:* the author says where it came from (stolen from a shop,
  buried once), so the source is a story.

## 7. Imports **[DECIDED 2026-12-30 — the owner: "yeah import money leaves"]**

The hole: an import is cloned from nothing at restock and the shop keeps the whole price, so *"cloning swords and putting
them as imports in a shop is a really easy way"* to make zorkmids. This settles what
[markets-slate](../society/markets-slate.md) § *The engine's backstop is imports* left tunable.

- ⭐⭐ **When an import sells, the import price leaves the shop**, which keeps only its margin. The money goes to the reserve,
  never to nowhere. *Proposed:* what is spent on imports pays for the grants that replace them.
- **So nobody bans imports; good content beats them.** A maker keeps the whole price, or undercuts. The import price is the
  ceiling.
- **An import is a want ad.** What was shipped in, and how many, is the list of what people buy that nobody here makes. It
  belongs in front of authors.
- **An import has a name and a price, and no simulation behind it.** *Imported from Hartwell.* When somebody builds Hartwell,
  it stops being one. The owner had asked why not *"just simulate the entire crafting supply chain"*; this lets it fill in
  where the demand is.
- *Proposed:* the import price is the Minister of Trade's. An author who sets their own has the hole back.

## 8. A place keeps its own books **[the owner's, 2026-12-30/31; the reading PROPOSED]**

*"we can live on grants for a while to try and stimulate a new economy but eventually any given extent has to manage its own
money sinks and faucets such that they're pulling money back out of the player into their accounts and keeping it
circulating."*

- **A place cannot give out more than it takes in, and what it is granted, lent or given.** So treasure and rewards come
  out of the account its visitors pay into, and nobody balances a dungeon from outside.
- ⭐ **Surplus finds deficit through banks and between authors [the owner]**: *"different content authors can lend to each
  other if their content is in surplus or deficit and none of that necessarily goes through the compact."* The mechanics are
  [capital-allocation-slate](../society/capital-allocation-slate.md).
- *Proposed:* a place pays rent for its ground and for the machine it uses, and that rent funds grants · a grant shrinks as
  a place finds its feet · a place that runs dry stays open at a guaranteed minimum: rewards stop, hired help goes home.
- ⚠ **The machine is unmeasured.** The live server has 2 GB for everybody, and `ParcelRecord.allowance` is an empty field.
  *Proposed:* a place over its budget is slow for the people in it and nobody else.

## 9. Settled by rulings already made **[the owner, 2026-12-31]**

- **Nothing is promised to stay as it was.** *"if you're expecting shit to behave statically after a weekly shutdown you're
  kidding yourself. no one should have that expectation."* A new version reaches what people own, as it does today, better
  or worse. ⛔ Rejected: asking each owner first. Undo is the version before, and people deal with it.
- **Secrets in a public repo:** spoilers are owned and tagged, and looking is the player's choice.
- **A studio:** whoever runs it says yes; credit is whose lines survive.
- **A flood of generated villages:** each still needs ground and money, like anybody's.
- **A place that breaks the rules:** the conduct code covers what you build as it covers what you say. ⚠ A place cannot be
  reported yet.

## 10. ⭐⭐⭐ The path decides how code runs, and everybody is a wizard (2026-12-31) **[the owner's, as quoted]**

- ⭐⭐ **The platform is never the content.** *"it shouldn't be able to do anything special that anyone else can't do. no special
  brains, no special rooms or npcs. it's all just content running a set of interfaces the platform provides but the platform
  is never the content, ever."* So the owner's bar and the next Terminus use the box like anybody's.
- ⭐⭐ **No wizard flag.** *"if everything is organized under path-addressed extents like everything else, you can literally make
  everyone a wizard and just control what paths they write/read."* One question, *do you hold this ground?*, where there
  are two today.

| ground | code there |
|---|---|
| `/platform` · `/lib` · `/system` · `/trade` | runs in Node: it is the engine |
| `/world` · `/goods` · `/guild` · `/corpo` · `/home` · `/studio` | runs in a box |
| `/culture` · `/morality` · the law | none |

- ⭐⭐ **What the words mean:** *"when we use the term 'wizard' what we really mean is 'player acting as labor as opposed to
  consumer' and 'mortal' or 'player' is them acting as consumer. but anyone can be either/both."*
- **Nothing special for engine ground.** *"the PM already seats everyone and if seats are vacant fills them by fiat."* Which
  institutions hold what is not decided, and nothing here waits on it. *(A fact to remember then: code in any part of the
  engine can reach all of it.)*
- **`eval` is everybody's**, in their own home, in a box *(follows)*.
- **Law owed when it is built:** Access Act 3.1 to 3.5 are written around the flag.

## 11. ⭐⭐⭐ The platform has the verbs; content has the reactions (2026-12-31) **[DECIDED — the owner: "yeah that's the picture"]**

*"we've kept verb affordances out of the content for a reason. right now you never have to reason about a whistle or you
shouldn't have to. putting the verb on the whistle is a bit of an antipattern … that's how classic MUDs worked for
everything. every little thing provides its own little actions everywhere with their own parsers. I'm trying to avoid that
nonsense. the idea was you learn classes of things and through that the verb/interface."*

| | says | whose |
|---|---|---|
| **mixin** | what the verb is and how it works | platform |
| **class** | which mixins go together | platform |
| **row** | what this one is like | content |
| **script** | what is odd about this one | content, in the box |

- ⛔ **Content never defines a word.** So no place can take `look` or `quit`, and a command stays the player's own act, run by
  the engine.
- ⛔ **Mixins are never composed in a row.** *"mixins have to be composed on the class not in the content."* A combination the
  platform lacks is a new class, asked for or sent in.
- **So a whistle is a row** of a class any blown thing is a row of (*"it's just a subclass of Thing that we can make whistles
  and other blowables out of"*).
- **A person never needs a class to carry a verb.** The verb is the seat's: what a job may do is data on the job already
  ([employment.md](../../subsystems/employment.md)).
- **A script reacts**: whatever may be done to a thing, the thing may answer. A new platform verb can be answered the day it
  ships.

**The retired Terminus is the evidence.** It had 28 files of its own, about 1,600 lines, and none was a brain. Ten were
command code, and none needed a new word: `blow` is anything blown · `tally` is making a mark · `lease`, `unlease`,
`provision`, `unprovision` and `stall` are renting · `remodel` is decorating what you rent. Eight more were classes that
mostly carried a verb. Six were rooms that come and go, two a business run its own way, two the rest. ⚠ **They were missing
kinds of the platform's, dressed as content.** *(An earlier draft read them as proof that a command is the first door to
build. It is the opposite.)*

*Proposed test:* one place wants it, a script; three places want it, the platform.

### How a script answers **[PROPOSED 2026-12-31, but for what is quoted]**

The engine's own habit, handed to authors: it asks `can…` before a thing is done and says `on…` after (`canOpen`,
`canTraverse`, `onEntered`, `onStruck`).

- **`canTake`**: say nothing and it goes ahead; return words and it does not happen, and those words are why.
- **`onTake`**: it happened, and this is what comes of it.
- **A verb still means what it means.** A script may refuse it or answer it, never make it into another act.
- **Who may answer, nearest first:** the thing · the people who saw it, through what they notice (npc-behavior-slate) · the
  place. The first refusal wins.
- **Echoes are cut short**: things that set each other off are stopped after a few rounds, and the author is told.

⭐⭐ **Whose pen is it? [the owner: "power flows from the pen. that's always the first dynamic you should be looking at"]** A
script has the pen its author has, and nobody else's:

| | whose | so |
|---|---|---|
| refusing what people do in a place | the holder's | anything they like |
| leaving the game | the platform's | never stopped |
| somebody's own things | theirs | refused or answered, never changed |
| their record, balance and messages | theirs | unseen, unless shown; a script sees what anybody in the room would |
| the ground next door | its holder's | out of reach |
| other scripts of the same pack | the same author's | shared freely |
| reading a script | open source | everybody |

### ⭐⭐⭐ A script is a class that extends one of ours (2026-12-31) **[the shape PROPOSED, and tried; the demand is the owner's]**

The owner, on moving the lounge's warren out of the platform: *"'place that grows and shrinks' handwaves a lot of what
intelligence the lounge is actually leveraging … you're still gonna need a warren in the lounge pack on top of it extending
it or whatever."*

So content does write classes. The platform puts its **author-facing bases** in the box, and a pack extends one:

| | holds |
|---|---|
| `Warren` (platform) | all that touches the game: make a room, wire the way, move somebody |
| `LoungeWarren extends Warren` (the lounge's pack) | the intelligence: who goes where, which room is next and on which wall, when to close one |

- The author overrides what they care about and calls `this.…`; the base's methods are the doors.
- The base decides what may be reached. A class in the box adds no mixin and no verb (above), and the live object is still a
  platform class named by the row.
- ⭐⭐ **Nobody picks which classes may be extended.** The owner: *"why do we have to pick which classes get extended and which
  don't?"* Any may be. The author surface already says what each one lets an author call and override (`@hook`; CLAUDE.md
  § *The author-surface projection*), and the box can be built from it. Counted roughly: 1,500 classes and mixins, 8,500
  methods, over 600 `@hook` marks.
- ⭐⭐ **One check at the crossing, not a gate on each method: whose is the thing being called?** Yours: whatever its docs show.
  Somebody else's: what looking would tell you, `affect()`, and reacting. So the open setters of § 3 need no gates for the
  box's sake.
- ⚠ **Needed for it:** the box must hold a live thing as a handle and call its methods, not only read a description.
- **A script may `await`** (tried 2026-12-31: a two-leg walk, the game ticking throughout). The box has no loop of its own;
  the game wakes it. A wait does not survive a restart.

**Tried 2026-12-31** (scratch folder, the box of resilience-slate's second trial): a TypeScript `LoungeWarren` with the
shipped rules (seat the least full, open at ten, close under three after a wait) and three kinds of room. 34 arrivals filled
four rooms in 7.6 ms; an emptied one closed. The memory limit, unproved before, refused a script that ate memory, and the
same box went on seating people.

### ⭐⭐ Causes cross the line; hands do not (2026-12-31) **[DECIDED — the owner: "yeah that's right, write it down"]**

A script may only push what is its author's. What our own code does from there goes where the world takes it: her barrel
explodes, and the fire reaches the bakery next door. That is allowed, and it is hers, on the record.

- **So the physics is where the security is.** Whoever wants to reach across a line will use an honest method that does more
  than it says. A platform method says what it touches.
- **The act keeps its author's name** all the way through, as a player's act does (narrative.md's act id; the harm ledger).

### ⭐⭐ Whose is it: the rule already ships (2026-12-31) **[PROPOSED: using it here]**

The one check at the crossing asks what `ownerOf` answers for a good today (chattel.md): **an owner's stamp, else the land it
is part of, else its author.** For an author's script:

| | may push it |
|---|---|
| her people, her fittings, a sword on her shelf | yes |
| that sword once somebody has bought it | no |
| a stool carried out of her tavern | yes: it is still hers, and stolen |
| a visitor; a visitor's horse | no |
| the lounge, from a script in the bar | no: one pack, two holders |

- **A script may always act on the thing it belongs to**, whoever owns that now: a bought sword still glows near goblins. The
  new owner's title reaches nothing else through it.

**What becomes of call security.** The owner asked *"do we need to rethink our call security?"*
- The engine's gates (about 2,400) stay, and keep our own code honest.
- They no longer have to hold off an author. The crossing does.
- Money, land, votes and identity stay sealed for everybody.
- The owner's theory, that the engine meters who is calling what, was right. It lacked a boundary to meter at, since all
  code ran in one room.

### ⭐⭐⭐ The doors are where the game can see (2026-12-31) **[the idea is the owner's; the rest PROPOSED]**

Tolla was moved into the box to count what a real character needs: **thirteen doors** *(build-4's experiment; its report is still to
come)*. We had asked for as few as possible. The owner turned it round: *"I'm actually okay with this growing a bit if it provides
the backbone for us to instrument our other systems. it might be useful the same way the trope system is useful in a variety of
dynamic outcomes."*

A script can do nothing but through a door. So everything any author's character ever does passes through one short list of named
acts, and each time the game knows who, to whom, which script, which version, and what came of it. Nobody has to add a log, and
nobody can leave one out. What reads from that one place:

| | what it gets |
|---|---|
| **tropes** | beats, from authors who have never heard of beats |
| **standing** | which place somebody was held by, and by what |
| **the court** | *which version did this*, already on every line |
| **the author** | what their character did last night, in the words they wrote it in |
| **the person** | what hit them, when they ask |
| **us** | which script was running when the game stopped |

**What the demo found** *(build-4, branch `spike/tolla-in-a-box`, 2026-12-31; finished)*:

- Her seven brains run on thirteen doors, nine if those that are one act are folded. Nine existed already; four were invented. None is hers alone. 283 lines an
  author could write, for 727 of ours, and she behaves as she did.
- ⚠ **The doors stop growing and the questions do not.** One of them, *look*, answered sixteen different questions, and an author who needs a fact it lacks waits
  for the platform. That is the real price.
- ⭐ **Looking has to be a question and not a description.** Describing the whole bar takes 55 to 95 ms and the whole game waits; asking about one thing takes 0.1.
  *Proposed:* the door is a query in the language players already use to name things (MQL), which answers with things, and a fact is then asked of a thing.
- The box itself costs almost nothing: 0.15 to 0.2 ms through a door, 0.15 MB for all of her.
- A mistake names the author's own line, and the rest of the game goes on. An endless loop is stopped in 56 ms and cannot be caught.
- *To change before it is real:* a box for each script and not for each character, since one script broke the other six · a command's words and its parts given
  separately, so a path need not be chopped into a word · a saved script can be undone.

- **The count levels off**: 16 with the two behaviors that were missed, 19 after Dave, and still 19 after Stew and a storekeeper. About two more for what is
  designed and not built.

**Rules for the real one**, each from something that went wrong: nothing that fails in a box gets out of it, loading included · processor time is limited and
not the clock on the wall · a script says only so much in one turn · a script that keeps failing loses its turn · whose work something is does not depend on
who happened to set the script off · ⭐ **a seat's powers are the person's and not their script's**: what a job may spend, a script spends only if whoever holds the
ground has said so.

So the measure of a door is not only how few there are:

- ⭐ **A door is an act somebody in the world would recognize**: *ordered a round*, *called a colleague over*, *put out a lamp*. A door
  that is only a convenience for the script tells nobody anything, and belongs in a library the author's script carries.
- **It may grow with what can happen, and not with who is doing it.** A new kind of act earns a door. A new character should not.
- **Reading is a door too, and is not written down** act by act: looking round a room is not news.
- ⚠ **What it records follows the privacy table** ([privacy-slate](./privacy-slate.md) § 5b). That she greeted you is an act. What you
  said back is yours.

## 12. What an author hears back (2026-12-31)

The owner: *"I don't think most people will be writing code by hand to be honest, most probably claude with the MCP. so you'd
probably know better than I do where all we want to be filing alerts. I do want the player to have visibility into this stuff
if they opt in, probably some log level setting maybe with topics as a refinement."*

**One stream, two readers.** An agent knows only what its last call told it, so it gets the lines in the answer. The person
gets as much of the same as they have turned on.

**What an agent needs [PROPOSED]:**

| | today |
|---|---|
| a save answers with whether it runs | engine code: yes. ⚠ A broken **row** answers *No diagnostics* (access-tokens.md) |
| a try answers with what the room saw, what the script did and what was decided | `run` returns the lines printed, and no more |
| why nothing happened: what was noticed, how it ranked, what the script returned | nothing. The ladder works it all out and says none of it |
| skip ahead in time, in a sandbox | a test world only |
| put it back and try again | nothing |
| one problem said once, with a count | nothing |

**What a person can turn on:** `notify level log <level>` ships (the inbox build), and `log` lists even what was not printed.
*Wanted:* by place or pack as well, *notify level log debug hartwell*. For the alpha the default is generous (§ 2).

**Away from the game [PROPOSED]:** the box and the bases an author extends, as a package. The repo is on the author's machine
too, where an agent works best; a script is made right there, then brought in.

