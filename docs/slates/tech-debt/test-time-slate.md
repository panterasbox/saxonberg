# Where the test hours go

> **Status: MEASURED 2026-12-31, nothing decided.** The owner asked what else we have never considered, as WASM had not been,
> and to start with *"the agents spending hours on tests"*. So this starts from the hours and not from a tool.

## 1. The full run is an hour, and most of it is not testing

`testing.md` still says about 15 minutes. The last recorded full runs took **57 and 78 minutes** (build-2, build-3). From
build-2's logs of 2026-12-31, 62 packages, 28,502 tests:

| CPU time | share |
|---|---|
| **loading the game, again, for each test file** (`collect`) | **81%** (227 minutes) |
| running the tests | 12% (34 minutes) |
| everything else | 7% |

The server is 34 of the 54 minutes of wall time in those logs, over 2,262 files: 162 CPU minutes of loading for 27 of testing,
about **4.3 seconds of loading a file**. One 14-test file run alone took 17 to 18 seconds, 0.4 of them its tests.

In the seven days before, the four builds asked for tests near a change 241 times, a drive or wire run 397 times, and a full run
62 times *(matched from their commands; most ran in the background, so the hours are not known)*.

## 2. Why each file loads the game again

So that no test can leave something behind for the next. Sharing one load was turned down, rightly (`testing.md` § *Declined —
isolate: false*): the game keeps registries in memory, and a leak from one file into another is the hardest failure to find.
**That choice stays.** The question is only what a fresh load costs.

## 3. What a fresh load costs, four ways *(a copy in a scratch folder; machine busy, load 7 to 9)*

| | one load |
|---|---|
| inside the test tool, average of the full run | about 4.3 s |
| the way the live server loads its files | 3.3 to 3.7 s |
| **all of it built into one file first** (1.7 s, once) | 0.85 s |
| the same, compiled once and kept | **0.51 to 0.56 s** |

So the time is in finding, translating and wiring 829 separate files, and hardly at all in our code running. If every server test
file loaded in half a second, the arithmetic says about **10 minutes** where it is now 34, with isolation as strict as today.
*That is arithmetic and not a run.*

## 4. What is in the way

- ⛔ **Our security knows code by the file it came from** (`FromModule`, the stamp and branch guards read the caller's file).
  In one file everything looks like the same caller, and the guards refuse, as they should. They were **switched off in the scratch
  copy** to get the timing. A real one has to keep each piece's name: a table from position to file, read by the guards.
- Tests that swap a module for a fake need that module loose.
- A change to one file means building again: 1.7 seconds.

## 5. How others do it

They pay for the start once. A browser starts one process, warms it, and copies it for every tab. A database restores a
snapshot instead of replaying history. ⭐ The same idea is worth trying on the other wait: **a world stood up once and copied
for each drive**, where today every drive boots its own. *Not measured yet.*

**Measured since** *(build-3, 2026-12-31, one run of one ordinary drive on an empty database, load 5 to 9)*: **235 seconds before the
first step, for 24 seconds of steps.** Loading code 8 · database and reading packs 21 · installing packs 36 · catalogues 21 · the
map 11 · ⭐ **standing up the 67 boot entries 108**, of which the log says almost nothing · opening the world 14 · the harness's
clock jump and sign-ins 15. So the pre-built file is for tests and not for drives, and the 108 seconds are what to look into. The
live game stands up the same entries. **Build-3 looks into it next [the owner, 2026-12-31].**

## 5a. What a world does while it starts *(build-3, 2026-12-31; load 4 to 7, like runs varied by up to 40%)*

| | empty database | nothing changed |
|---|---|---|
| the test world | 211 s | 182 s |
| set up like the live game, on this machine | 130 s | 66 to 94 s |

The 108 seconds are **one** of the 67 entries; the other 66 take about 6 s together. Slowest first, all of it our own code on one thread and not
the database:

⛔ **The first of these is a defect and not a trade-off [the owner, 2026-12-31: "hasn't the whole point from the very beginning to
lazy load objects?"].** It has. On 2026-05-05 a way out was built to load its far side only when somebody goes through it. On 05-22 the
exits an author writes in a row got a loader of their own, which fetches the far side as the room is made. Its comment says *lazily*, and it
is not. The load-on-use rule was made on 10-14 and its two gates watch what starts with the world and what searches the rows; neither watches
this. So: mend it, and add the gate that would have caught it (*making one place makes no other*).

1. ⭐ **A place loads the far side of every way out of it, and waits.** One shop in Terminus pulls in most of the city: 8,981 of 9,662
   objects. The live game has the same chain through its travel consoles, about 30 s. *Mend: load the far side when somebody goes or looks. Danger:
   people who work while nobody watches need their places standing.* ⚠ With strangers' places joined to ours it only grows.
2. **An install where nothing changed still loads every class any row names**: 1,894 files, 21 to 28 s live. *Skip a pack that has
   not changed.*
3. **Stock is made twice**: filled from its row, destroyed, then made again from what was saved. *Do not fill what is about to be
   restored.*
4. **Every olive is an object**: 2,024 of the 3,526 made at a live start. *A count on a stack; a content question.*
5. **An object costs about 10 ms**, most of it the proxy and the security checks.

What each mend would save has not been measured. Findings: `spike/test-load`, `test-load-findings.md`.

## 6. Next, if wanted

1. The table that keeps file names, tried against the escape tests: if those cannot be kept honest, stop.
2. The full suite both ways, same commit, twice each. The number of tests must match exactly (`testing.md` § *The 49 missing tests*).
3. How long a drive spends standing the world up, and what a copied one would save.
