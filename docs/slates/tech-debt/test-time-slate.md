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

## 6. Next, if wanted

1. The table that keeps file names, tried against the escape tests: if those cannot be kept honest, stop.
2. The full suite both ways, same commit, twice each. The number of tests must match exactly (`testing.md` § *The 49 missing tests*).
3. How long a drive spends standing the world up, and what a copied one would save.
