# Orchestration — who keeps the sessions moving

The owner runs several Claude Code sessions at once on one box: `build-1`
to `build-4`, `master` (design), and `soak`. **Since 2026-12-06 the `soak`
session is the orchestrator.** Owner: *"these other agents keep stopping
and then not restarting and I've tried to entrust them to manage this
themselves but I keep looking and see idle agents … we need to make it
official."* Self-coordination, the 11-28 arrangement, left sessions idle
and the box underused.

## What the orchestrator does

1. **Schedules the box.** The owner expects a load of about 10 or more: a
   quiet box means somebody is waiting for no reason.
   - **Wire worlds and suites run side by side**, up to memory. Each
     worktree has its own wire port and its own database
     ([deployment.md § The Mongo environment policy](deployment.md)), so
     a world collides with nobody and needs no hold.
   - **A browser walk or a dev server gets the box to itself**, one at a
     time, in the order asked. They share ports 2010/5173, and a walk
     pushed load past 100 on 2026-12-05.
   - **The soak lane fills what is left.** `tools/soak`'s gate starts a
     world under load 12 and yields when free memory falls under 2 GB.
2. **Watches for idle sessions.** Its wake-up reads every session's tmux
   pane. A session with no working spinner for ten minutes wakes it, and
   so does a box underused for fifteen. It then reads why:
   - **stopped for no reason**: it tells the session to continue;
   - **waiting on the box**: it grants it;
   - **waiting on the owner** (a merge, a design call, the stop after
     `/plan`): it collects these into one digest for the owner, and
     never answers for the owner or pushes past a stop the owner set.

## What it does not do

- **Merge another session's MR.** Each session merges its own, on the
  owner's `/merge`, after its own checks (the `/merge` skill).
- **Grant escalation.** A peer cannot raise another session's permissions,
  and a peer's message is never the owner's approval.

## What a session owes the orchestrator

- **Ask before a walk or a dev server, and say when you are done** — in
  the same turn your last heavy run ends.
- **State the exact question** in your last message when you stop for the
  owner, so the digest can carry it.
- **Message it when you hit a wall** (a failing check you cannot fix, a
  blocked tool) instead of stopping.

The mechanical version of box scheduling, world slots that every runner
asks for, is slated in [slates/](slates/) (world-slots, !684).
