# Bug tracking — how a defect gets from a player to a fix

> Decided with the owner, 2026-12-11, out of the GitLab triage that took the board from 186 open issues to 108.
> The board had become a dumping ground — ideas, lint proposals, soak noise and real bugs mixed, nothing ranked —
> so it was ignored. These rules keep it a list worth reading, and keep a player's report from being one of the
> ignored things.

## 1. Issues are for defects only

A GitLab issue is **something broken**: the game, the client, a gate or a test doing the wrong thing. Everything
else has another home:

| it is | it goes |
|---|---|
| an idea, an enhancement, a design question | the slate that owns the subject (`docs/slates/`) |
| a proposed `lint:*` gate or a fix to one | [lint-ratchets-slate](./slates/tech-debt/lint-ratchets-slate.md) |
| a decision only the owner can make | asked in a design session, recorded in its slate |
| a failure in content that is offline | closed with the `offline` label |

## 2. Labels sort the board

Every open issue carries one from each axis:

- **where it came from** — `player` (a report from a player), `soak` (a failed long-run drive), `build` (found
  by a build, review or audit). A `player` issue outranks every other at the same severity.
- **how bad** — `critical` (security, data loss, money created or destroyed, a crash a player can cause),
  `launch` (touches the launch world: the lounge, Dave's Bar, Market Street, sign-in, chat, forums, money,
  moderation, the stream), `backlog` (everything else).
- `offline` — only for closed issues in content moved to the test harness.

## 3. Players report in the game

Players never need GitLab. Business is done in the engine (the owner, 2026-12-11), bug reports included:

1. **A player reports** in the game — the *Bugs* forum subject. A report says what they did, what they saw, and
   where.
2. **The orchestrator triages** the subject on a schedule. A real defect becomes a GitLab issue labeled
   `player`, with a link to the thread; a duplicate is pointed at its issue; a question or an idea is answered in
   the thread.
3. **When the fix ships**, the thread gets a reply naming the release that fixed it. *A reporter who never hears
   back stops reporting* — that reply is the part that matters.

## 4. Who reads the board

The orchestrator (the soak session) triages, labels and batches; builds take issues as batches by area, never one
at a time; the owner sees the `critical` and `player` issues, and decides what only they can decide.
