# Publication slate — how anyone's work reaches the world: sandbox, frontier, pack, admission

> **Status: DESIGNING** — opened 2026-12-11; § 4 ruled the same day (4–12 provisionally) with the owner (*"yes write the publication slate"*). Nothing new is
> built. It is the ONE map over thirteen slates that each designed a piece of contribution, written so the **beta
> gate** ([go-live-slate § The phases](./go-live-slate.md)) — *an outside author can build, through the game's
> permissions, with credit* — has a design to be measured against.

The owner, 2026-12-11: *"everything we should be doing for a supposed intern we should be doing for my own work as
well … we need to figure these things out and then start dogfooding it."* And: *"I'm figuring most people will develop
on server then export to a content pack that's in a repo of their own somewhere, and submit that repo/pack to the compact
for approval … we'd have to decide if everything needs to be in a pack or if you can have 'frontier content' … just out
there not attached to anything except our own production infra … separate from the sandbox."*

## 1. The ladder **[DECIDED — the owner]**

| rung | what it is | whose pen | survives |
|---|---|---|---|
| **1. Sandbox** | the holodeck — private, anything goes | yours | nothing reaches the world |
| **2. Frontier** | content authored live in the game, on land you hold title to | **the title holder** (title + house rules) — **no review** | the live database, its nightly archive, the Friday restarts |
| **3. Pack** | frontier content exported into a versioned pack in its own repo | **the pack's maintainers** | wherever it is installed — resets, other instances |
| **4. Admission** | a pack claiming land or powers it does not already hold | **the Compact**, by an act of admission (legislative — the Terminus Charter is the first) | the realm; installed in a Friday release |

**Code is a gate at every rung**, not a rung: a pack's `src/` (and the code-naming fields `class`, `brains`) needs
**wizard review by the executive** — code can get round every permission (Access Act 3, the wizard's duty).

**What the ladder makes true:**
- **Small fixes need no machinery.** A fix to frontier content is an edit by the pen-holder; a fix to someone's pack
  is a request to its maintainers; a fix to the Compact's own packs goes through the executive.
- **Only rung 4 is a public process** — the legislature deciding who gets land and power, which is its job.
- **Frontier is real but local** — it becomes a pack only when its author wants it portable, reproducible or
  installable somewhere else.

## 2. Rulings that ride with it **[DECIDED — the owner, 2026-12-11]**

1. **Workshop local, register at the act.** Development, tests, wire worlds and their databases stay on whoever's
   machine (for now the owner's workstation — [releases-slate § 0](./releases-slate.md)). **The game MCP instruments the
   work as it happens**: every authoring act, the owner's and every build agent's, is reported to the alpha server and
   recorded there to the author's character — the owner: *"I still would prefer if this somehow ran through an MCP that
   could instrument every little operation and inform the alpha server of all contributions being made, even by
   myself."* The code still reaches the server by merge and hot reload; the record does not wait for it. The weekly notes
   ([releases-slate § 3](./releases-slate.md)) summarize what was recorded.
2. **The owner's own work is the dogfood** — the path an intern would take is the path the owner's merges take.
3. **Pack versions are semantic** (`major.minor.patch`) because packs depend on each other (`requires`); the platform
   keeps date versions (`YYYY.WW.N`). A release reads *Saxonberg 2027.6 ships terminus 2.3.0*.
4. **The monorepo is not split yet** — packs are already separate packages; an outside pack lives in its own repo from
   day one. Revisit when a second outside pack exists.
> ⚖ **Superseded 2026-12-13 (owner):** the MCP has no reporting half — *"wouldn't the gameservers authoring service do everything?"* Credit at the act is the game server's own authoring record for every act that lands through it; the MCP is only a client ([game-mcp-slate](./game-mcp-slate.md) § 5).

5. **The game MCP moves up** ([game-mcp-slate](./game-mcp-slate.md)) — it is the wire between the workshop and the
   register: every authoring act is reported through it under the author's identity, and builds read the live record.
6. **The destination is live authoring** (releases-slate § 0): source is written through the game's writers, gated by
   title and the wizard flag, and hot-reloaded. The workstation is where that happens *for now*.

## 3. What already exists, by rung

| rung | shipped | designed, unbuilt | where |
|---|---|---|---|
| 1 sandbox | containment, the wardrobe, shared circles, jurisdiction-targeted eval | draft-overlay compose, circle transfer, `SandboxApi.inspect` | [sandbox.md](../../subsystems/sandbox.md), sandbox-slate |
| 2 frontier | the pen is title (`AccessApi.can`), `write`/`make`/furnishing, `write --extends`; the code fields gated on `isWizard`; `git` wave 1 (status, diff, log, publish, revert) | the per-field policy and catalog validator, `describe`, quotas, co-owned spaces | scoped-authoring-slate, git-workflow-slate |
| 2→3 export | `pack resolve … --export` — a stamped row back to its own pack, in a workspace, inside a conflict | `pack export <pack> <path…>` for an unstamped row, the reference resolver (`requires:` vs incomplete) as the publish check, `--dry-run`; one inert clone per pack as its target | contribution-slate § 3, gitlab-and-packs-slate § 2b |
| 3 pack | the `pack` verbs (install, provision, sync, diff, resolve, pin, staff, status); `maintainers`; the capability rung; `sourcePack` stamps | the version machinery (`version` is inert), the review tiers (cosmetic · local · systemic · constitutional), repos on the GitLab npm registry, signing | content-packs-slate, content-packs.md |
| 4 admission | the Terminus Charter (law); install grants a pack's claims | the admission check at install (owed — law-owed-code-slate § 4) | legal-code-slate § Admission |
| code gate | `isWizard` write gate; MRs | a pack that gains a module file stops loading until admitted; a CI guard on the MR author's linked identity | gitlab-and-packs-slate § 2a–c |
| credit | `authoring_events` (Layer B); source provenance (Layer D); `CreditRouting.isReleased` | ownership resolver (Layer A), dependency credit (Layer C), the sampler and use counter | provenance-slate, attribution-slate |

## 4. Conflicts between the slates

Ruled 2026-12-11 (the owner: *"follow master with hot reload, and go with c on #3"*), after the owner set the
destination (releases-slate § 0). **#4–#12 accepted provisionally** — the owner: *"I guess I accept them for now. we're
gonna have to work through this stuff with real changes to see what works and what doesnt."*

1. **Source writes on the live box — KEPT** *(ruled)*. The destination is live authoring through the game's writers,
   gated by title + the wizard flag, hot-reloaded; game-mcp's `write:source` scope stays. For now the owner writes on the
   workstation and merges; that is where the work happens, not a rule against the box.
2. **Credit is recorded at the act** *(ruled)* — content authored in the game credits at the act (as contribution-slate
   § 4 says); code written on the workstation credits when the MCP reports the act, to the author's linked character.
   Git is evidence. Not at release.
3. **Frontier earns labor credit by USE** *(ruled — option c)* — credit follows players actually using it, measured by
   attribution-slate's use counter, which makes building on your own land unfarmable. ⚠ The use counter is unbuilt, so
   until it exists frontier content earns nothing; an installed pack is credited the same way.
4. **Install grants claims; admission is legislative.** *Recommend:* install refuses a claim no act of admission cites
   (already owed in law-owed-code-slate).
5. **"An operator admits a mod"** (gitlab-and-packs § 2a). There is no operator office. *Recommend:* **the executive**
   admits code, by a recorded wizard review.
6. **Two meanings of "sandbox".** *Recommend:* provenance's `/home` prefix becomes **unreleased**; *sandbox* means the
   holodeck only.
7. **Three ownership models** — parcel title, pack `maintainers`, provenance Layer A. *Recommend:* title is the frontier
   pen, `maintainers` the pack pen, and Layer A resolves to whichever holds the path — not a third model.
8. **content-packs Part 1 sends "local" changes to the locality's committee.** *Recommend:* the committee reviews only
   land the locality's government holds; a private holder's frontier is theirs.
9. **attribution § 4e puts a state-reviewed publish gate between sandbox and live.** *Recommend:* re-home it to rung 4 —
   the measured profile is evidence for an admission, not a gate on the frontier.
10. **Which way GitLab membership flows.** *Recommend:* granted by hand in alpha; the game decides from beta.
11. **gitlab-and-discord § 2 keys "live" on the merge.** With the box following master that is now right: a merge goes
    live by hot reload. *Recommend:* keep it, and announce the week through the weekly notes.
12. **contribution § 7a makes a token content-only.** *Recommend:* tokens carry `write:source` only with title + the
    wizard flag over the path — the same doors as a person (game-mcp § 3.2); code trust never comes from the token alone.

## 5. What no slate designs yet

1. **Frontier as a named thing** — a marker that tells an authored frontier row from a play-minted one (both are
   unstamped today; pack-boundary-slate open item 2), naming its parcel and author.
2. **Frontier survives** — the nightly wipe takes parcels and groups and re-grants only pack claims, so a player's
   frontier title would not survive one. The wipe goes before launch (the owner), but restaging on restart
   (staging-slate § 7) is still open.
3. **The sandbox → frontier crossing** — sandbox-slate hands it to an unwritten publish gate.
4. **`pack export` for unstamped frontier rows**, into a pack its author maintains.
5. **The pack semver contract** — what counts as a breaking change to a pack's public surface; how `requires` pins a
   version range (unknown ids are ignored today).
6. **The act of admission → install pipeline** — an enacted admission becoming an install in a Friday release; and
   the way down (uninstall, the vanish problem — pack-boundary § 3).
7. **The executive's code review as a recorded act** — who reviews a pack's `src/`, and where the review is written.
8. **The GitLab account ↔ Compact character link** — the OAuth link, mapping MR authors at release, feeding
   `authoring_events` (Access Act 0.4 names it; nothing designs it).
9. **House rules on frontier land as permissions** — branch-policy's `writers` takes modules only.

## 6. What the beta gate needs from this

Beta (an outside author can build, through the game's permissions, with credit) needs: rung 2 with a working pen and
its marker (§ 5.1–2), the export (§ 5.4), packs with versions (§ 5.5), credit at the act through the MCP (§ 4.2,
§ 5.8), the use counter (§ 4.3), and § 4.4–12 ruled. Admission (§ 5.6) and the code review record (§ 5.7) are needed the first time an outside pack
claims land or ships code. The alpha needs the MCP's reporting half — the owner's work, recorded as it happens.
