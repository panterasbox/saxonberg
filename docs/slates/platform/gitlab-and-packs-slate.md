# GitLab and packs slate — three front doors, content packs and mods, packs in their own repos

> **Status: UNBUILT** — designed at high level 2026-10-22 with the owner, out of the stream
> overlay conversation ([broadcast-ready](./broadcast-ready-slate.md)). What ships: the
> in-client git facade — authors never touch git; `GitApi` commits the live tree and pushes
> ([git-workflow.md](../../subsystems/git-workflow.md)); authoring by title over a resource,
> never a tier ([access.md](../../subsystems/access.md)); packs with `maintainers`, and the
> rung recorded at install — a pack with `src/` is a *capability pack*
> ([content-packs.md](../../subsystems/content-packs.md)); GitLab issues for limited bug
> tracking; CI on GitLab.
> **Left:** the three front doors · the names (pack · mod · DLC) · ⭐ enforcement in three
> layers with the game as the authority · ⭐ the inert clone per pack and the invariant that
> nothing is pulled into a running tree · the optional pack guard · packs in their own repos (the platform pack stays with the engine) · the
> pack audit — which packs are really platform · GitLab issues with an in-game front door ·
> GitLab account linking · GitLab as an optional integration a realm turns on · the overlay's
> project feed
> **Size:** a build

## 0. The problem **[DECIDED — the owner]**

*"I wanna get people into the app for either playing or creating content, but that might
mean giving them git access — definitely for wizards. We might need an interim level
between mortal and wizard for content developers that want to work on packs in their repos.
They still can't write TypeScript modules but they can commit content to the git repo. …
We have a model right now where we always commit within the client itself so you never have
to deal with git yourself — it's all hidden behind a facade. But I'm gonna wanna give real
GitLab access to some people, maybe a lot of people."*

## 1. ⭐⭐ Git is the substrate; three front doors for three audiences **[DECIDED]**

| audience | front door | sees GitLab? |
|---|---|---|
| players | the game — they report bugs in game and never need an account | no |
| authors | the game — the in-client facade commits for them, as now | no, unless they want to |
| content developers, wizards | GitLab directly — repos, merge requests, review | yes |

[contribution-slate](./contribution-slate.md) § 7 (*two audiences, two paths*) is the
in-game half; this slate is the GitLab half.

## 2. ⭐⭐ Packs and mods — the names **[LEAN — the owner's]**

The owner: *"you're bringing back a concept I had originally that we kind of abandoned — two
different jargon for downloadable content: content packs and mods, mods being things that
actually have TypeScript modules in addition to just Mongo content."* And: *"what about 'DLC'
vs 'mod'? … I dunno what's the most used."*

How games use the words:

- **DLC** almost always means **official content from the developer**, often paid
  (Paradox's expansions, Bethesda's add-ons, Steam DLC) — it says *who made it*, not what is
  in it.
- **Mod** usually means **made by the community** — and most mods in the big modding scenes
  are data (a Skyrim plugin is mostly records); in Factorio everything is a mod, in Lua.
- ⭐ **Minecraft splits on code against data** — the owner's split: built-in, code-free
  **data packs** and **resource packs**, and **mods** in Java that need a loader.

The lean: **pack** for data, **mod** for code (Minecraft's convention); **DLC** only for
official storefront content, if the [distribution](./distribution-and-hosting-slate.md)
storefront ever sells any. Today's ladder (*data pack · capability pack · mod*, where "mod"
meant a kernel MR) becomes **pack · mod**, and the old mod rung is simply **a kernel change**.
The final words are the owner's; the rename is a deliberate sweep, not piecemeal.

- **The discriminator is file type** — any module file (`.ts`, `.tsx`, `.js`, `.mjs`) makes it a
  mod, wherever it sits; not a `src/` folder.

## 2a. ⭐⭐⭐ Enforcement — the game is the authority, in three layers **[DECIDED — the owner]**

The owner: *"troubleshooting issues happens on a live install, and you just work directly on
the live compilation units on disk or data in Mongo. That's all gonna check wizardness on a
live running game, even if your own pack's git repo doesn't care. I would think the repo
maintainer would want to respect the game's permissions then, even if it doesn't have to.
But they have no way to do that under your model."* The first draft enforced only at the
deployment and left the repo blind; corrected:

| layer | owner | required? |
|---|---|---|
| **the in-game path** — export, the inert clone, commit (§ 2b) | the game's permissions | always, for anyone working through the game |
| **the pack guard** in CI (§ 2c) | the repo's maintainers | ⭐ optional — their choice |
| **admitting a mod** at deployment | the operator | always |

- **The game decides who is who** — who is a wizard, and who maintains which pack (the
  manifest's `maintainers`, title over a resource). That is the existing code-trust axis and
  the existing title axis — no new account level. A content developer is a maintainer of a
  pack.
- **The deployment is the backstop** — a pack containing a module runs only once an operator
  admits it as a mod, whatever its repo allowed; ⭐ a pack that gains a module file stops
  loading, loudly, until admitted.

## 2b. ⭐⭐⭐ The inert clone — how a live instance contributes **[DECIDED — the owner]**

The owner: *"the alternative is letting someone do a git clone inside saxonberg … only wizards
get directories in the source tree, though, because only they can write source … unless you
do git clones to some other space outside the source tree in the game, and it's not managed
as source, it's just managed as an inert git clone just for git operations."*

- **One working copy per pack, outside the source tree** — never loaded, never executed; the
  server runs only what is deployed. It exists for git and nothing else.
- **It is the export's target** — edit live (content in Mongo by title, source by code trust),
  export Mongo to pack files ([contribution-slate](./contribution-slate.md) § 3, the
  export), and the files land in the pack's clone.
- **Its permissions are the game's** — content files need title over the pack; ⭐ module
  files need code trust to commit, the same check the source tree uses. A text file in an
  inert clone is not code until merged and deployed, but the commit respects who may author
  code.
- **Checked out by the pack's maintainers**, by linking the pack to its repo on this instance.
- **Per pack, not per person** — content is shared world state; contributors work on branches.

```
edit live (Mongo by title · source by code trust)
  → export into the pack's inert clone
  → commit (module files need code trust)
  → push a branch → merge request (the pack guard, if the repo uses it)
  → merge → the operator deploys → the install reconciles
```

### ⛔ Invariant — nothing is ever pulled into a running tree

The owner: *"that works as long as we assume the clones are all inert. If we ever do this
with the live git clone we're in for trouble."* A pack's clone is **inert**: never loaded, and
**nothing is ever pulled or merged into a running tree.** Code reaches a running game one way
only — deployment, then the install's reconcile. The only live tree is the engine's own
checkout, which `GitApi` commits from and only **pushes out**
([git-workflow.md](../../subsystems/git-workflow.md) records why it can never switch or pull
under a running server). Pack clones never gain that power.

## 2c. ⭐⭐ The pack guard — optional, and the maintainer's **[DECIDED — the owner]**

The owner: *"someone cloning the repo and trying to contribute should be rejected if the game
doesn't know about them. And all this should be optional too — it's still up to a repo
maintainer how they wanna run their repo. It's just to their benefit to restrict code
changes to wizards."*

- Anyone can fork a public repo and open a merge request; the check happens at **merging**,
  where a repo can say no.
- **The guard is a CI component a maintainer chooses to include** (one `include:` line). On
  every merge request it asks the pack's **home instance** two questions:
  1. **Does the game know this person?** — is the merge request's GitLab author linked to a
     game identity? If not: *"the game doesn't know you — link your GitLab account in
     Saxonberg to contribute."*
  2. **May they do this?** — content files need the pack's maintainers; module files need a
     wizard.
- ⚠ **It checks the merge request's author, never a commit's** — a commit's name and email are
  text anyone can type.
- **It binds only when required** — GitLab's *pipelines must succeed*, and never behind a
  manual start.
- **The home instance** — a pack may run in several realms, so it names its authority in its CI
  settings.
- **Why a maintainer would** — a pack whose history holds only changes the game would have
  allowed is one operators can admit easily; an unguarded pack is reviewed the hard way.

## 3. ⭐⭐ Packs in their own repos **[LEAN — the owner]**

The owner: *"probably in their own repos. At some point I need to audit our content packs
and figure out which ones aren't really optional and should be platform. At the very least
the platform pack will want to be in the same repo as the rest of the game, but most of the
other packs probably should move to their own repos."*

- **The platform pack stays with the engine.**
- **The audit comes first** — which shipped packs are not really optional and belong in
  platform (a pack every world needs is platform by another name).
- **Then most packs move to their own repos** — content developers stay out of the engine,
  and the deployment manifest (already `pnpm add @saxonberg/content-<id>`) is the only file
  that changes per pack, as content-packs.md already anticipates.
- Separate repos sidestep per-folder ownership in the monorepo (GitLab's code owners may be
  a paid-tier feature).

## 4. Issues — GitLab for now, with an in-game front door **[DECIDED for now — the owner]**

The owner: *"issues in GitLab is fine for now. I'm not wild about it, I'd kinda like to
explore alternatives, but it works for what we need it to do right now."*

- **GitLab is the system of record** for tracking.
- ⭐ **An in-game front door** — a report verb or card files an issue through the API;
  players never need an account, and the reporter sees its status back in game.
- **Discussion and ideas stay in-game**, in the forums ([forums.md](../../subsystems/forums.md)):
  talk is diegetic and open to everyone; tracking is GitLab's. That split avoids the main
  cost of GitLab — two homes for discussion.
- **Alternatives** stay open (§ 8).

## 5. Identity and access **[LEAN]**

- **GitLab account linking** works as Twitch linking does; GitLab is also an OAuth provider,
  so it can be a login.
- **Review and merge** are GitLab's merge requests; its approval rules **enforce** who may
  merge into a shared world — the Compact's meta committee **decides** it.
- ⚠ **Seats** — GitLab.com's free tier limits private groups to a few users; as an AGPL public
  project the platform likely qualifies for GitLab's open-source program. Check before
  planning on *a lot of people*.

## 6. ⭐⭐ GitLab is an optional integration **[DECIDED]**

Git is portable; GitLab's API is not. Self-hosted realms ([managed
hosting](./distribution-and-hosting-slate.md)) may not use GitLab, so **the core depends only
on git**, and issues, merge requests and the overlay's project feed are **an integration a
realm turns on**.

## 7. The overlay's project feed

The stream's passive build content reads real project state instead of guessing what an
agent is doing (*"which may be nothing at all, depending on the stream schedule"*): the
current milestone and its progress, open merge requests and their pipelines, just merged
(the changelog), issues closed this week, and ⭐ *"your bug report got fixed"* — a player's
in-game report closing on stream. See [broadcast-ready](./broadcast-ready-slate.md) § the
lower third.

## 7a. ⭐⭐ Who needs what on GitLab (2026-12-31) **[asked by the owner; PROPOSED except where marked]**

The owner: *"figure out exactly how we're using gitlab and what we expect of all different types of users … it's a big trust
boundary and I wanna know exactly the ramifications of including new people in the org."* The repos and clones are
[publication-slate](./publication-slate.md) § 8.

**Nobody needs a seat to contribute.** The project is public: people fork it and send a merge request.

| seat | what it gives | when |
|---|---|---|
| none | fork, send changes, report | everybody |
| Planner | sort and label issues | the first person who offers |
| Developer | branches in our repo | somebody worked with every week |
| Maintainer | merging, settings, **and the CI variables: the deploy key and the AWS login** | almost never |

| who | account | where the work goes |
|---|---|---|
| a player | none | reports from inside the game (§ 4) |
| somebody with a home | linked | their own repo; the game's account pushes, they are the author |
| somebody changing the engine | linked | a fork, then a merge request |
| the box | its own | pushes live fixes to a branch |

**Changed on GitLab, 2026-12-31 [DONE — the owner: "do it"]:** `master` takes pushes and merges from **Maintainers** only. It
had taken them from Developers too, so a Developer seat would have changed the live game. `DOCS_MIRROR_REMOTE`, a login
that pushes, is now given to protected branches only; it had been open to every pipeline.

⚠ **The free plan's limits** (read from GitLab's docs that day): no cap on members of a public group · naming people on a
protected branch, required approvals and Code Owners are paid · project access tokens are paid, so the box needs an ordinary
account or a deploy key of its own · the open-source programme gives the top plan free, but asks that the group not seek
profit and that every project carry an OSI license, and the packs' Creative Commons may not pass. *The game knows who
holds each path, so it can ask for the holder's yes itself.*

⭐⭐ **The game writes to nobody's repo but by its own account, let in one repo at a time [DECIDED — the owner, 2026-12-31]:**
*"let people add our bot, one repo at a time."* The game holds no key that writes as a person.
- **Linking an account says who somebody is**, and nothing else.
- **To author from inside the game**, they add the game's account to their repo. The commit's author is still them; the
  account only pushes. They may put it out again whenever they like.
- *Follows:* the seat they give it is their choice. As a Developer it pushes a branch they merge; as a Maintainer, straight
  in.
- *Follows:* each server has an account of its own, so letting ours in lets in nobody else's.
- Somebody who only works on their own machine need not add it at all: the game reads a public repo without it.
- ⚠ The free plan has no project token, so ours is an ordinary account. It wants a strong login of its own, and no seat it
  does not need.

**What a commit carries.** A plain sentence first; then trailers: the pack, who reviewed it, whether an agent wrote it. The
author stays git's own author field.

**The game's own record stays small.** `authoring_events` says who, which path, when, and by which token; git holds the
change. *Wanted:* the commit's id on the row, so each leads to the other.

**The file is the truth and the database is installed from it**, in that order, always.

**Drafts:** cms-slate's changeset overlay was never built, and is dropped. A draft is a branch.

### Where review and bugs end up **[the direction is the owner's, 2026-12-31; the rest PROPOSED]**

*"if the game is successful over a long enough timeline we'll want bugtracking and code review inside our own engine running
in our client. but between now and then I'm up for whatever makes that transition the easiest later … there's a lot of claims
and deeds being recorded throughout all our processes and I dunno how well gitlab is built to capture any of it."*

- ⭐ **GitLab is never the only place that knows something.** It holds the code and runs the tests. The game keeps the record
  from the first day: who (the character, and by what right), what they claimed (*I read this and it is honest*), and what
  came of it (stood, struck, paid, taken back). GitLab knows an account, a seat and *merged*.
- **So an approval is an act in the game**, which then tells GitLab to merge, and the facts that matter ride in the commit's
  trailers too.
- **It moves over by pieces:** big changes read on GitLab and recorded in the game · small ones read and taken in the game ·
  in the end, all. By then only the screen changes.
- **The parts exist:** a bug is a thread with a status (forums), a review is a thread on a change, *I'll take this one* is
  the job board, a fix is a deed (chronicle).
- **Other tools were not compared, and need not be:** what is asked of the host is git, tests and a way out.

## 8. Open

1. **The words** — pack · mod · DLC, the owner's to settle; then the rename sweep.
2. **How a deployment admits a mod** — a manifest flag, a list, an operator verb.
3. **The pack audit** — which packs are platform.
4. **The repo split** — order, and how dependent packs version against each other.
5. **Alternatives to GitLab issues** — in-game tracking, or another tracker.
6. **The `class:` / `brain:` gate** — data that names code; settled by the split, or its own
   decision.
7. **The inert clone's home** — where on disk, and how a pack is linked to its repo.
