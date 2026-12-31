# Review, and bugs, in our own client

> **Status: OPENED 2026-12-31, in conversation with the owner.** What they said is quoted; the rest is **PROPOSED**. Builds on
> [content-authority-slate](./content-authority-slate.md) § *Review juries* and
> [gitlab-and-packs-slate](./gitlab-and-packs-slate.md) § *Where review and bugs end up*. GitLab goes on holding the code and
> running the tests.

## 1. Why ours

*"I really think we're in a position here to reinvent what the review process is for the modern software development
lifecycle, as enforced by our three-branch government, review being mostly judicial in nature. this is why I think I want to
try to bring all tooling in house."*

A line-by-line diff was made for a person checking a person's typing. Agents write now, a lot and quickly, and the lines are
mostly fine. What goes wrong is above the line: the wrong thing changed, or the right thing in the wrong place. So the first
screen should not be lines.

## 2. How the owner reads a change **[as told]**

*"I wanna collapse things by content pack usually so I can open them one at a time. and I usually start with server/ and any
platform code before I do content changes. … it's not obvious what's content vs documents. plus all this new instrumentation
we're adding to the code I really want that to stand out in the source, I couldn't care less about what specific line changes
are most of the time. I'm more interested when I see things like "Mobile" changed. we had to change how agents move? why now?
that's behaved the same way for months there's something wrong going on here. unless maybe it's obvious and it's a bugfix or
something and I just keep going. it depends on what I manage to see in my scan and don't."*

## 3. It was tried on a change already reviewed

The inbox build (!946, 438 files, 20,584 lines), scanned from git alone, no model: kernel source only, **longest untouched
first**.

| untouched for | times ever changed | lines now | file |
|---|---|---|---|
| ⭐ 125 days | 6 | 7 | `api/mudlog.ts` |
| ⭐ 119 days | 2 | 41 | `platform/idea/api/MudlogLogic.ts` |
| 49 days | 5 | 41 | `api/diagnostics.ts` |
| 37 days | 5 | 26 | `platform/idea/PressBoard.ts` |
| 29 days | 3 | 32 | `lib/persistence/Forkable.ts` |

⭐ **The first two are what the owner caught by eye.** On 2026-12-29 they stopped that review at Mudlog (*"supposed to be very
simple"*), and a mixin and two features came back out. Sorted by size instead, the
two come 80th and 29th of the 102 kernel files changed. This is what was merged, after that review had already cut it down.

⚠ One change is not a proof. ⚠ Git forgets a file's age when it is moved: several at *29 days, changed once* are old files
that were renamed. The tool has to follow a thing through its moves.

## 4. The first screen

1. **What it says it is**, and beside it what it touches, worked out by the machine. The two disagreeing is the first thing read.
2. ⭐ **Things that were quiet and moved.** By the *thing* (Mobile, Mudlog, MQL), not the file. Beside each, **the law it is
   changed under** (§ 5a). None, and it does not come to review. The reader's answers are one key:
   *fine · ask · no*.
3. **What it adds to the world**: goods, money, doors, keys (pipeline-edge-cases § 17).
4. **What changed about the rules**, from the marks we put in the code: who may call it, what law it enforces, what is saved,
   what may not be overridden, what an author may hook, and where a check was told to look away. In that build: 145 lines
   about who may call were added and 15 taken away, and **the 15 are worth more reading than the 145**. 30 places tell a check
   to look away.
5. **The rest, folded.** The platform first, then each pack closed, opened one at a time; inside a pack its source, its
   content and its documents apart. Tests and generated files last. The lines are there when wanted.

**Ask it.** On any row, talk to the agent that has read all of it, as the owner does now. What is said becomes part of the
review, so the next reader sees what was asked and what the answer was.

**It learns from what is missed.** When a version is struck, or a review stops at something the first screen did not show, that
is a new row for the screen. This is the retro, kept by the court.

## 5. How the three branches divide it

| | |
|---|---|
| **the executive** | builds, runs the tests, puts live what was let in |
| **the court** | reads: the juries, the list of what to look for, the last word |
| **the legislature** | sets the terms: what must be read, by how many, what it pays, what may be spent on it |

A review is a small case. It has a claim (*this does X and nothing else*), evidence the machine gathers, a finding, and
somebody who answers for it. That is why the court's parts fit it.

## 5a. ⭐⭐⭐ A change cites its law **[the owner's, 2026-12-31; the workings PROPOSED]**

*"what the author needs to write is law. because most requirements should come from some law either natural or common or
statutory or whatever. even if the author is minting their own local laws to support their code, at least it's bound in law and
we can migrate laws around jurisdictions as we need to. a bugfix may just cite like 'this bill supports fixes like this one to
content I have the pen over' … if power comes from the pen then the pen must be bound by law and that's what the review process
is confirming. the law can say a lot about our standards technical and otherwise. we could even make our 7 lenses law though I
don't really think that's what they're for."*

So the author does not explain themselves. They say **by what right**, and a reviewer reads the law and the change and asks
whether the one covers the other. An agent may find the citation; the author answers for it.

**Tried on changes we have made** (1,176 provisions stand in the law today; six places in the code cite one):

| the change | its law | covers it? |
|---|---|---|
| a typo in Dave's Bar | Access Act 2.1: the pen is the holder's | ✅ all of it |
| milk goes sour in a warm room | nature: *microbial spoilage* | ✅ |
| a smith who never sells to a thief | none yet. The author writes it: a house rule at `<their ground>/law/`, which the House Rules Act already allows | ✅ once written |
| the inbox | the Record Act says what is kept and who may read it, and not that there should be one | ⚠ partly |
| **Mudlog, changed by the inbox build** | nothing | ⛔ which is the question the owner stopped the review to ask |

**Three kinds of right, and each reaches a certain distance:**

1. **The pen.** *It is mine.* Enough for anything that stays on your own ground, and never past it.
2. **A law that asks for it**: of nature, of the realm, of the place. Enough for what it describes, wherever that is.
3. **A new law.** When nothing covers a change, that is what is really being proposed. On your own ground you write it. For
   the platform it is a **bill**.

⭐⭐ **So a requirements doc is a bill.** It says what must be true, and not how. Once passed it is not thrown away, as ours are
today: its lines go into the law, and the code cites them for as long as it stands. Then the three branches are the three
documents we already write: *requirements* (legislature) · *plan and build* (executive) · *review* (court).

- **A house rule and what the place does must agree**: the House Rules Act has said so since it was written (0.3: *the difference
  is a defect for the holder to mend*). With citations, a reviewer can see it.
- **Laws move with the thing.** A rule written for one smithy goes in its pack. If the city wants it, the city adopts it; the
  code still cites the same words, held one level up.
- **Technical standards are law's work too, but not statutes.** We rewrite those weekly. A short act gives the Ministry of
  Engineering the keeping of a book of standards; `antipatterns.md` and `review-questions.md` are that book. The kernel's own
  promises are there already as laws of nature: *derive, don't track* · *a preview is the outcome*.
- **The lenses are not law**, as the owner says. They are how a law is argued for. A bill may be asked how it fares under them;
  nobody is judged by them.

⭐⭐ **The law is read by agents, for people [the owner, 2026-12-31].** *"a lot of this relies on agents being able to read the
legal code for the developer and making sure their changes conform. like I said it's a new age and we're really on the
frontier here. there's a reason the tagline is Gamified Government for Digital Communities that's the promise we're making and
each word is operative."* So how long the code is does not matter much: 1,176 provisions is nothing to an agent, and no
developer is asked to know them. Their agent does this at three moments, and the court's does it again:

- **Before**: *what does the law say about what I am about to do?*
- **While**: *this would break the House Rules Act; here is the sentence.*
- **At the end**: the citations, one to each thing changed, and what it found no law for.

**What still has to be short is what a person is judged by.** Nobody is held to a rule they could not have asked about, so the
sentence itself is always shown, beside what it covers, and *what does the law say about this?* is a question anybody may ask,
playing or building.

⚠ **An agent will find a citation for anything.** A wrong one is worse than none, because it reads like permission. So the
court's agent is asked the other way round, *what in this change does the cited sentence not cover?*, and *everything cites the
pen* is caught by the machine: a change that touches one thing past your ground may not rest on it.

## 6. Who pays for the reading

The owner: *"plug LLMs into it all too depending on how we want to do key sharing and budgeting and pooling and such. I feel
like the state should find a way to pay for this stuff it's labor after all on behalf of the state. let's make sure people have
the tools they need."*

- **The state pays for the first reading of everything**: one pass, the page every juror starts from. It is the court's tool,
  as a courtroom is.
- **A juror may ask more of it**, up to so much a review. Past that they use their own, if they like.
- **Most of § 4 costs nothing.** Rows 2 to 5 are git and arithmetic. The model is for the *why* and the talk, which is what keeps
  the bill small.
- **From the real books, under a line of its own** ([books.md](../../subsystems/books.md)), with a stop: when the month's money is
  gone, the free part still works and the reading waits or is done on a juror's own.
- ⚠ **Pooling is of money and not of keys.** A key is somebody's account, and lending one makes them answer for whatever is done
  with it; what each provider allows has not been checked. Money given for it is a gift to Fund like any other.
- **Writing owes reviewing** stays as it is, by size. The state pays for the tool and the debt pays for the attention, which is
  what is scarce.

## 7. Bugs

*"same thing goes for bug tracking, though I think that one is a little less revolutionary than review is."*

One thing of ours is better than any tracker: a bug happens **somewhere, to somebody, in a version**. So `report` from where
you stand fills in the place, what you did, what came of it and what is running, and it goes to whoever holds the place. The
house first, as with everything (moderation-slate). It is a thread with a status; *I'll take this* is the job board; the fix
names the bug, and the one who found it is credited as well as the one who mended it. A bug in the engine goes to the executive.

## 8. Open

1. The first list of what to look for: `review-questions.md` and `antipatterns.md`, and what the owner does by feel and has
   never been written down.
2. What *quiet* means for a new pack with no past.
3. When it stops being a page beside GitLab and becomes the place a yes is given.
