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
simple"*), and a mixin and two features came back out. The seven lines left in it were the smallest thing on the page and
the first thing on this list. Sorted by size, the way every tool does it, they are near the bottom of 102 changed kernel files.

⚠ One change is not a proof. ⚠ Git forgets a file's age when it is moved: several at *29 days, changed once* are old files
that were renamed. The tool has to follow a thing through its moves.

## 4. The first screen

1. **What it says it is**, and beside it what it touches, worked out by the machine. The two disagreeing is the first thing read.
2. ⭐ **Things that were quiet and moved.** By the *thing* (Mobile, Mudlog, MQL), not the file. Beside each, one line from
   whoever wrote the change: **why this, why now**. No line, and it does not come to review. The reader's answers are one key:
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
