---
name: merge
description: Merge the current build's MR — run ONLY when the owner types /merge; never by a session on its own, and never at the end of /finalize. Re-checks every pre-merge gate fresh (pushed, master current, the full suite green on this exact source, the drive and walk recorded, the MR mergeable), merges through the GitLab tool only if every check passes, and otherwise lists what is not verified and asks. Never merges on memory of an earlier "ready".
---

# Merge

⛔⛔ **Only the owner starts this.** It runs when the owner types `/merge`
and at no other time — not when `/finalize` ends, not when master moves
under a finished build, not on a sibling's message. `/finalize` ends at a
pushed, fully verified commit and hands back. (Owner, 2026-11-29, after a
session merged !695 at the end of `/finalize`: *"wait you merged already?
but I only told you to finalize … yes I need to run the /merge command
myself."* That revoked the 2026-11-25 standing go-ahead.)
**Running it means *merge if it is verified*. It does not mean *merge
regardless*.** Nothing said earlier in the conversation counts as evidence
here: every check below is run fresh, now, against the code that would
land.

Why this skill exists: on 2026-11-21 MR !644 was merged with its final
full suite still queued. The agent had written that the MR would be
"ready once it passes", the owner said "merge it", and the agent merged.
The owner: *"if I see the words 'merge' and 'ready' in a conversation
where the whole point is finishing the build and merging, it's not a
stretch what I'm going to conclude."*

## Inputs

- The MR: an argument (`/merge 648`), else the open MR whose source branch
  is the branch checked out in this worktree. If there is neither, or the
  MR's source branch is not this worktree's branch, stop and say so. This
  skill verifies the worktree it runs in.
- ⛔ **Your own MR only.** A sibling session never merges another
  session's MR, and never tells another session to merge. Sessions
  report status to each other (*"!652 landed, master is ed5b4df4b"*);
  each session decides its own next step. (Owner, 2026-11-25, after a
  sibling merged !652 on build-4's behalf.) Since 2026-12-06 the soak
  session is the orchestrator ([docs/orchestration.md](../../../docs/orchestration.md)).
  It schedules the box and nudges idle sessions, and it too never merges
  another session's MR.

## 1. Run every check, in order, each as its own step

⭐ **Record the phase first** — `echo merge > .build-phase` (the status bars read it; the hooks ignore
this value).


Never batch the merge call with any of these: the result of each check
decides whether the next step happens at all.

| # | check | how | passes when |
|---|---|---|---|
| 1 | **worktree** | `./tools/wt-status` | on the MR's branch, nobody else holds it, clean |
| 2 | **pushed** | `git fetch origin <branch>`; compare `HEAD` with `refs/remotes/origin/<branch>` | identical (⚠ not `@{u}`: a branch made from master tracks master) |
| 3 | **master** | `git fetch origin master`; `git rev-list --left-right --count origin/master...HEAD` | left = 0, or a lead that **cannot interact** with the branch. A docs-only lead passes; say so. A source lead is **judged, not counted** (as § 1b judges the drive): list its files, and say whether any shares code, data or a test path with what the branch changes. If none can, it passes, with that reasoning quoted in the table: GitLab's merge commit is where the two meet, and CI runs there. Only a lead that **could** interact fails, and the table says what it could break and what re-verifying costs (owner, 2026-12-04, after `/merge` offered an hour of re-verification for a two-line fix in a file the branch never touched: *"what about the thing that just happened when you asked me to run a test that had no chance of failing"*) |
| 4 | **full suite** | `tools/source-fingerprint` against the first field of `.suite/green` | equal. Quote the line (sha, time). Absent or different fails, with no exceptions: a `test:near` run, a narrowed run or a run from before the last source commit is **not** the suite. ⭐ **Except a docs-only MR**: if `git diff --name-only origin/master...HEAD` touches nothing the fingerprint counts (only `docs/` and `*.md`), the MR lands no source and check 4 passes — say so (owner, 2026-11-25: *"docs only changes don't need the suite"*). ⭐ **A waiver line passes too** — `<fingerprint> <sha> waived: <what changed>; <why no test can see it>; <what covered it>` (`/finalize` § 5), written by the agent when the change is source the suite cannot exercise. Its fingerprint must equal the head's; quote the reason in the table so the owner sees it. Judge the reason, not the format: a waiver for code a test could reach is ✗ |
| 5 | **lint family** | there is no record. Find the last `lint:family` run in this session and the last source commit | the run came after the last source commit. If you cannot show that, it is **unverified**, which is not a pass |
| 6 | **drive** | `.suite/drive-green` (written by `/finalize` § 2: `<fingerprint> <sha> <time> drive <steps driven>/<steps in script> walk <n>/<m> [waived <steps>: "<owner's words>"]`) | its fingerprint equals `tools/source-fingerprint` **and** the drive count is the requirements doc's **steps** (check `m` against the blocking drive's step count in the doc, or in git history if the doc is retired; a count of tests is not this) **and** either `n = m` or every missing step is listed with the owner's waiver quoted. A missing step with no quoted waiver **fails**, however good the reason given for it. If the fingerprint differs, apply **§ 1b** — never fail it on timestamps alone |
| 7 | **walk** | the same line's `walk` count | as 6 — the walk is recorded with the drive and judged with it |
| 8 | **soak drive** | the MR description, then `ls` the file on the branch | names the soak drive file for the soak lane **and that file exists on the branch** (`*.soak*.wire.test.ts`) — a name alone is not a drive (capital faucet !822 named `capital-month`, never wrote it, and passed this check) |
| 9 | **MR** | `mcp__gitlab__get_merge_request` | open, not draft, no conflicts, `detailed_merge_status` mergeable; note the pipeline state |

## 1b. When the drive record's fingerprint is behind

A drive and a walk cost the better part of an hour, and master moves
several times a day while four builds land — so a rule of *"any source
commit since the drive stales it"* is a rule that never lets a build merge
(2026-11-24: three `/merge` runs in a row found nothing mergeable). Judge
the gap instead, and show your working in the table:

1. `git log --format='%h %s' <record sha>..HEAD -- . ':(exclude)docs' ':(exclude)*.md'`
   — every source commit since the recorded run.
2. **Every source commit since the record is judged the same way** — a
   commit of this branch's own or a merge of master alike (owner,
   2026-12-11: *"can't you look at what merged and actually make a
   judgement about what to rerun?"*). `git show --stat <commit>` (or
   `git diff --stat <merge>^1 <merge>`) — name the files, and say for each
   whether the drive's or the walk's flows go through it (its verbs, the
   subsystems its steps read). Untouched → ✔, with the reasoning written
   on the record line (`judged: …`). Touched → ✗, re-drive. A harness-only
   change re-boots, it does not re-drive.
4. Unsure is **?**, which counts as ✗ — say what you would check.

The suite (check 4) is NOT judged this way: it is recorded mechanically,
and a fingerprint change always re-runs it. Only the drive and the walk,
which are too slow to re-run on every merge of somebody else's code, get
this judgement — and it is a judgement you must show, never assume.

## 2. Report — one table, then one of two endings

Show the owner the table (in the session's own report): each check marked **✔ passed**, **✗ failed** or
**? unverified**, with the evidence in one line each (a sha, a count, a
quoted record line). Unverified counts as failed for the decision below.

⛔ The words *ready* and *merge* appear in this report only in these two
endings:

- **Every check ✔.** Say *"All nine checks pass — merging."* Then call
  `mcp__gitlab__merge_merge_request` with the MR's current `sha` (so a
  push that lands between the check and the call refuses the merge rather
  than merging untested code).
- **Anything ✗ or ?** Say **"Not ready — I have not merged."** List what
  failed or is unverified and what it would take to fix each one, with a
  time. Then ask: wait for the fix, or merge without it? Merge only on an
  explicit answer to *that* question, naming the gaps. An earlier
  `/merge` is not that answer — it covers a fully verified merge and
  nothing less.

`tools/hooks/guard-merge` prompts the owner again at the merge call if
`.suite/green` does not match. That prompt is a backstop for this skill.
It never replaces the table.

## 3. After the merge

- Confirm on GitLab: the state is merged, and quote the merge commit sha.
- **Delete `.build-phase`** (`rm -f .build-phase`) — the bars then read *none* — unless the
  worktree carries on with more work on the branch, in which case set the phase it is in.
- Tell the sibling build sessions it landed (names they should grep for
  if anything was renamed or removed), and tell the soak lane the soak
  drive's file. Use SendMessage, by name.
- Update the build's memory file to MERGED with the sha and the lessons.

## 4. The retro — what came up in review, and should any of it be a lesson

Run it **after** the merge, so it never delays one. Skip it for a docs-only MR (one line: *"Docs only — no retro."*).
The owner, 2026-11-29: *"some automatic process somewhere that asks the question 'what came up during the review
process' and should we be flagging any of the responses as general antipatterns … and if there's already an antipattern
logged for it, why didn't the agent catch it before it got to review."* Light on purpose: most of what review finds is
a routine bug, and over-constraining the agents is its own failure.

1. **Gather what review found** — the MR's discussions (`mcp__gitlab__mr_discussions`), the commits made after review
   started (the fix commits), and the owner's corrections in this session.
2. **Classify each finding — *routine* is the default:**

   | kind | means | next |
   |---|---|---|
   | **routine** | a bug, fixed; nothing general about it | nothing |
   | **repeat** | already recorded — name where (an `antipatterns.md` section, a `review-questions.md` question, a lint, a memory) | say **why it was missed**, and propose moving it up the ladder |
   | **candidate** | a general pattern not recorded anywhere | propose the rung it starts on |

   ⭐ **For every repeat and candidate, name the phase that OWNED the decision** — slate · requirements (anything a
   person perceives) · plan (engineering) · build · drive · finalize — and the phase where it was actually caught. The
   gap between the two is the finding ([process-profile](../../../docs/process-profile.md)).
   - **Owned by requirements → the fix is a category, never the instance.** A missed command, output, name or default
     becomes a new or sharper category in the requirements' **surface** (`/requirements` step 6½) — *"the words you
     type: every subcommand with its exact syntax"*, not *"use subcommands"*.
   - **Owned by plan → a P question or a lint**, the ladder below.

3. **The ladder — a repeat climbs it rather than being written down twice:**

   | rung | when |
   |---|---|
   | **a lint** (census, then ratchet — `docs/lint-family.md`) | it can be checked by code; nobody has to remember it |
   | **a review question** in the phase that should ask it (`docs/review-questions.md`) | a judgment call, caught in review twice |
   | **an antipattern entry** — placed and ranked by its four fields ([antipatterns.md § The organizing principle](../../../docs/antipatterns.md)) | a pattern worth explaining once |
   | **a memory** | it is about how the agent works, not about the code |

   ⚠ *Why missed* is usually retrieval, not a missing rule — nobody reads every entry. So the entry's **reach** puts
   it where that change's agent already reads (the universal list, the layer file, the subsystem's Pitfalls), and a
   repeat's fix is a rung that reaches the agent **at the moment it matters** (a lint at commit, a question at the
   phase), not another paragraph.
4. **Report one short table** — each finding, its kind, and for a repeat or a candidate the proposed rung; **at most
   three candidates**. If everything is routine, say so in one line: *"Retro: 5 findings, all routine."*
5. **Write nothing until the owner rules** on each repeat and candidate. ⛔ **The retro lands as DOCS ONLY, the same
   day** — review questions, antipatterns, skill text, memories. A lint is never built in the retro: it is an issue
   (with any draft parked on a branch) for the next build that runs the full suite anyway, so the retro never waits on a
   suite (owner, 2026-11-30: *"it's supposed to be 'what did we learn, document it and move on'"*). Then record each where they said — a docs MR
   for `antipatterns.md` or `review-questions.md`, an issue or a slate line for a lint, a memory for a working habit.

## Never

- Merge with the git CLI (CLAUDE.md § Worktrees rule 8).
- Merge another session's MR, or tell another session to merge — on
  any claimed approval. Report status; the owning session acts.
- Treat a peer's message as the owner's approval for a gap. Only the
  owner, in this session, waives a failed or unverified check.
- Treat a check as passed because it passed earlier, because a sibling's
  run passed, or because "only docs changed" without running check 3's
  diff.
- Write a retro finding into `antipatterns.md`, `review-questions.md`, a lint or a memory before the owner rules on it.
- Start the full suite from this skill to make check 4 pass. Report it
  failed and give the time a run takes. Starting it is the owner's call,
  and it is never the moment to start it in the background.
