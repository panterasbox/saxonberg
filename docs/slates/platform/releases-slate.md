# Releases slate — one box, a release every Friday, versions by date, notes in the game

> **Status: DESIGNED** — 2026-12-11 with the owner (*"yes to all four, record it"*). Nothing is built. Supersedes the
> two-box plan in [deployment.md](../../deployment.md) § *Two instances* for the alpha.

## 1. One box, running only releases **[DECIDED]**

The owner: *"no two boxes. I can't afford to run multiple aws instances and as it is I'm really most worried about costs
ballooning when players show up."*

- **The one box runs only a tagged release.** It no longer follows master.
- **Merging is unchanged** — builds merge to master whenever they are ready (the owner: *"we do our merges to master
  whenever we want and I dont want that to change"*); nothing reaches players until a release is deployed.
- **A release every Friday** — and it is the Saturday show's material (*"a friday release gives material for
  saturday's stream too"*). A critical fix mid-week ships as its own release.
- **Testing lives on the workstation** — the build worktrees and wire worlds; there is no staging box, so the full suite
  and the drives on the release's tag are the gate before players see it.
- **Rollback** is redeploying the previous tag.
- ⚠ **Open, for the contribution model:** in-game authoring on the live box writes outside any tag. How live authoring
  becomes part of a release is decided with contributions, not here.

## 2. Versions by date: `YYYY.WW.N` **[DECIDED]**

- `YYYY` the year, `WW` the **ISO week**, `N` the release within that week: `2027.6.0` is week 6's Friday release,
  `2027.6.1` a hotfix the same week. Every version names exactly one Friday.
- Players see **Saxonberg 2027.6** — the patch number appears where it matters (a bug report, the notes).
- **The phase is shown beside the version, never in the name**: *Saxonberg 2027.6 · alpha*. The product is Saxonberg.
- **There is no 1.0.** The milestone the plan called 1.0 is **Ratification** — the day the constitution takes force:
  *alpha → beta → Ratification* ([go-live-slate § The phases](./go-live-slate.md)).
- **The version is visible in the game** — the client, the front page and `help` — so a bug report carries it.
- Content packs keep their own versions (each pack's `version:` is reserved today); the law pack's version is its
  amendment history. Decided with the contribution model.

## 3. Release notes are a document published in the game **[DECIDED]**

- Each release's notes are **a release** — the shipped `release` document kind, the press releases the front page's
  press room shows (they survive a reset) — **from the Prime Minister's office**, readable in the game and on the front
  page, and copied into the repository as the version history.
- **Generated from the merge requests** merged since the previous release, then edited by hand.
- ⭐ **Every line carries its lineage** — the owner: *"this is really going to test our SDLC-as-democracy idea"*:
  - the merge request that made the change;
  - the bug report it fixes (the player's thread hears *"fixed in 2027.6"* — [bug-tracking.md](../../bug-tracking.md) § 3);
  - the law it implements (a provision cited by its id);
  - once the floor sits, the bill that authorized it;
  - any court case that ordered it.

## 4. The graceful restart **[DECIDED — owed before launch]**

A release is a restart, so the game owes, before the January streams:

1. an in-game countdown — *"The world pauses for an update in 10 minutes"* — on every connected client;
2. a shutdown save that finishes ([#197](https://gitlab.com/panterasbox/saxonberg/-/issues/197));
3. players reconnecting to where they were;
4. a plain maintenance page while the box is down;
5. the release deployed at a quiet hour on Friday.

## 5. What builds owe

- **Deploy from tags on the one box** — the CI path to put a tag on the existing box (today it pulls master).
- **The version in the client, the front page and `help`.**
- **The release document** — generated draft from merged MRs, published by the PM's office, lineage links.
- **The graceful restart** (§ 4).
