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

## 7. ⭐⭐ Every homedir as if it were git (2026-12-30) **[IN PROGRESS — the owner: "write it up but I'm not totally satisfied with it yet"]**

Where it came from: the owner wants to give people the pen, and boxed scripts ([resilience-slate](../tech-debt/resilience-slate.md)
§ *Strangers are a different question*) would let anybody write TypeScript in their sandbox. That leaves how work gets out.
The owner's frame: *"proceed as if every homedir was a git repo or submodule or something. I'm not saying that's what we'll do
but I think it helps figure some of this out."*

### The engine: tests gate the live game, not the merge
The owner: *"the thing that's blocking live changes is not merging it's running tests. we can't run tests on the alpha
production box … so we should probably be running a branch on production."*
- Work merges to master. The tests run elsewhere, never on the box. **When a commit of master passes everything, a `live`
  branch moves up to it, and the box follows `live`** (the follower already follows whatever ref it is given).
- *Proposed:* `live` moves whenever the tests pass, not weekly or monthly, which keeps releases-slate § 0 (no release cycle).
- Whoever can move `live` holds a wizard's trust, whatever the office is called.

### Everything written is in a pack
The owner's question: *"should everything be a pack unless it's in the sandbox/studio?"* **Proposed: yes.** ⚠ This replaces
§ 1's rung 2 (frontier content belonging to no pack). A pack already answers who maintains it, its license, what it needs,
who is credited, what to undo and what survives a reset; loose content answers none of them.
- **Written things are in packs; played things are in the world.** The chair's design is in the pack. The one you bought,
  scratched and left by the window is just your chair.
- **Your land comes with a pack**, so the first chair needs no paperwork.
- **Every pack is in a git repo from the moment it is made** (§ 8).
- ⚠ A new pack needs a reboot today (live-ops § *What a merge needs*). A pack that lives in the game must not.

### The frame, term by term **[PROPOSED]**

| git | here |
|---|---|
| a repository | a pack |
| your clone | the pack in your sandbox. *"in your sandbox, you're always working on a pack"*, perhaps several at once |
| a branch | a **draft**: a named set of changes to a pack |
| a commit | a saved version |
| a merge request | asking the holder of the land to take it |
| the deployed version | what is published |

⭐ **A draft and "going back to your sandbox" are one thing: a branch.** The owner separates maintenance (*"in place with
maybe this system of 'drafts'"*) from an expansion (*"work on the content back in your sandbox again. so you'd have two
copies running"*). Both are a branch of one pack. A fix lives an hour, an expansion for months. While the expansion is out,
fixes to the published version are brought into it, as a long branch takes in master.

- ⭐⭐ **A pack is relative to its root, so copies run side by side at different roots [the owner, 2026-12-30].** *"if you
  path address things relative to a root then you can have as many copies running as you want at different roots."* This
  replaces a proposal to lay a draft over the live game at its real paths, which the owner rejected (*"if the sandbox has
  the real bakery doesn't that defeat the point of the sandbox?"*). See *Relative paths* below.
- **Publishing takes the whole draft at once**, and undo is the version before. If the published thing changed underneath,
  it says so first.
- **Republishing is ordinary**, not a special case: it is the next version.

### Relative paths **[the principle is the owner's; the three kinds are PROPOSED]**
Counted 2026-12-30 over 6,911 pack rows: about 6,000 references to a row of the same pack and about 4,900 to a row of another
pack, all absolute; **two** relative. So nothing can be installed anywhere but where it was written.

| a reference to | is written as | so |
|---|---|---|
| my own pack | relative to the pack's root | the whole pack moves together |
| another pack | that pack's name, then the path inside it | it finds whichever copy is installed here: yours in the sandbox, else the live one |
| the world outside | **a socket the installer fills** (*my front door opens onto: ___*) | in a sandbox it opens on your foyer, live on the street, on another server wherever they like |

- **What stays absolute:** land and title, which are one real place, and the engine.
- ⚠ **A pack's `src/` cannot move this way.** Class paths and the call-security gates name absolute modules. Boxed scripts
  name none, so they move with their pack.
- ⚠ A pack needs **one** root. Some have several today (the lounge ships under `/world/lounge` and `/stuff/idea/lounge`);
  [pack-reorg-slate](./pack-reorg-slate.md) is already taking the shared ones apart.
- The conversion of a pack's own references is mechanical, and a lint can hold it. It belongs with the reorganization.

### Names **[PROPOSED 2026-12-30, in conversation]**

> ⚖ **Changed 2026-12-31:** `./` and `../` count from the file's own folder and not the pack's root, and our own packs are changed over, the owner's ruling:
> [packs-and-homes-requirements](../../requirements/packs-and-homes-requirements.md) § *How one file points at another*.

| I mean | I write |
|---|---|
| a row of my own pack | `./thing/oven` (from the pack's root, not the file) |
| a row of another pack | `/pack/cuisine/thing/almond` |
| a real place in the world | `/world/market-street`, as today |

`cuisine:thing/almond` was rejected: a typed `:` already narrows in MQL (`bookcase:rose`).

- **The short name is the pack's own**, mapped in its manifest: `uses: { cuisine: panterasbox/cuisine 2.x }`. The long name
  says who made it. So nobody hands out names, a fork is swapped in by one line, and it holds across servers.
- **What only the installer can know is asked for:** `asks: { front-door: where my front door opens }`. No install until
  each is filled.
- **Names are worked out at install** and the full path stored, as now. The running game never sees a short one, so the work
  is in the installer and the files.
- ⭐ **Nothing is private [the owner: "it's all open source didn't we decide that"].** Anybody may use, read, copy or change
  anything in any pack. A pack may list what it **promises to keep**: renaming one of those leaves a forwarding address,
  and removing one makes a new major version. Using something off the list works too. It may change in a later version,
  which reaches you only when you take that version.

### Who says yes **[PROPOSED; the owner has not ruled]**
The owner: *"the game's operators can decide from there whether they go to your git repo and publish the pack into the live
game … somewhere in all this code review needs to happen."* Proposed: **whoever holds the land decides.**

| what is in the draft | who looks |
|---|---|
| content and boxed scripts, on your own land | you |
| anything on land you do not hold, or needing land or powers you lack | the holder; for the realm's, the Compact |
| engine code (a pack's `src/`) | a wizard, always, and the tests |

### Open
1. **What a new version does to what already exists.** ✅ Mostly answered by what ships (§ 9): a changed row reaches every
   standing copy, owned ones included; a dropped row leaves the ones somebody keeps. *(An earlier draft said standing
   objects do not change. That is true of code, not of rows.)*
2. **Engine code in a sandbox.** Two versions of a boxed script can run side by side. Two versions of a pack's `src/` cannot
   share one server, so that work stays on the author's own machine.
3. Several packs in one sandbox: which are open for changes, and how one draft spans two packs.
4. Whether your own land really needs nobody's yes.

## 8. ⭐⭐ Which repos, cloned where (2026-12-30) **[the owner's, as marked; the rest PROPOSED]**

The owner: *"I need to know exactly what git repos are cloned where in all this. and if we need to break anything up."* This
answers git-workflow-slate's open question 1 (source-tree homes and the long-term repo shape).

- ⭐⭐ **`/home` is a path in all three trees [the owner]**: content and documents in Mongo, source on disk, where it is
  `packages/home/<you>`. Nothing has made one yet.
- ⭐⭐ **A homedir is one clone of one repo [the owner]**: *"one repo for my homedir like everyone else."* The clone is
  `/home/<you>` itself; a pack is a folder in it.
- ⭐⭐ **Authoring takes a linked GitLab account [the owner, 2026-12-30]**: *"I'd expect anyone that wants a homedir should
  link their gitlab account."* Playing never does: mail, maps and papers under `/home/<you>` are records and need no repo.
  **Whether a pack takes changes only from linked accounts is its holder's choice** (*"I suppose that would be up to them"*).
  *(Replaces a draft in which an unlinked author's repo sat on the box.)*
- ⭐⭐ **More than one author means a studio [the owner]**: *"for projects where there's more than one author we don't use home
  we use studio/."* So a GitLab account is a `/home`, and a GitLab group is a `/studio/<group>`.
- **A repo is a group of people who say yes together** *(proposed)*, never one repo per pack. The Compact's packs stay with
  the engine: one change often crosses thirty of them. A ministry with its own people could take its packs out later.

```
gitlab.com/panterasbox/saxonberg   the engine, systems, trades, law, the lounge
gitlab.com/bobalu/<home>           daves-bar/ …
gitlab.com/<a group>/<studio>      what they build together

packages/                          on the live box
  server/ client/ types/           the engine
  content/<pack>/                  every live pack, ours or not, at its approved version
  home/<you>/<pack>/               your clone, where you work
  studio/<group>/<pack>/           a shared one
```

- **The folder a pack comes in is not where its things go.** The pack says that: `packages/content/hartwell/` fills
  `/world/hartwell`; the copy under `/home` fills `/home/<you>/hartwell`, in your sandbox only.
- **Not submodules.** The engine's repo would need a commit for every save. The outside clones are folders it ignores.
  ⚠ It does not ignore them today.
- **Only packs, and a login script, are in the repo.** Mail, maps, papers and drafts under `/home/<you>` are records in Mongo
  and never go to git.
- ⭐⭐ **A new home is empty but for a login script [the owner, 2026-12-31]:** *"nothing but the one thing we may want to stock for
  them is a login script. I dunno what it would do by default but things like player settings might go in there so a player
  makes sure certain things are always reset when they sign in if they got changed."* *Proposed:* an `msh` script of ordinary
  commands, which every player has, GitLab or no · it arrives as a few lines with comments, the first script most people
  read · it runs as its owner after they are in the world, and only they may write it · ⚠ a broken one says so and never
  keeps anybody out.
- ⚠ **In a home, `edit` must write the file and install it.** Today a content edit writes Mongo alone.
- **Moving from a home to a studio** changes the path, and must not change who anybody is
  ([authoring-walkthroughs-slate](./authoring-walkthroughs-slate.md) § B).

### ⭐⭐ Three trees, one folder of files (2026-12-31) **[asked by the owner; PROPOSED]**

The owner: *"home dirs are actually three different directories in three different trees … the document tree which the game
saves back to for persistence a lot in places but the player may also just write to like their logon script. and any of these
doc tree changes may want actual real git commits in a content pack somewhere."*

**What people write goes in git; what happened stays in the database** and its nightly archive. A document's kind already
says which it is (document-store.md: `shipped`, `filed`). Counted 2026-12-31 over 100 kinds:

| | kinds | such as | in git |
|---|---|---|---|
| shipped | 56 | scripts, recipes, laws, emotes, tropes | yes |
| filed by the game | 35 | votes, calendars, maps, court cases | never |
| both | 6 | edition · illustration · local-law · program · release · ship | the ones somebody wrote |
| neither | 3 | log · subject · venue-eighty-six | no |

- **On disk a home is one clone holding what is written for all three trees**: content rows, code, and shipped documents
  (`login.msh.yaml`). The game installs the rows and the documents from it. Beside them in Mongo, with no file behind
  them, are the filed ones. `ls` shows one home.
- **Writing a shipped kind writes the file, installs it and commits.** Filing one touches no file.
- **Something that happened can be kept with a pack on purpose.** A picture commissioned in the game is a record; *keep it
  with the bar* writes it into the pack, so it goes wherever the pack goes.
- ⚠ **A law the floor passes must commit itself.** Enactment writes the law's document in the database and nowhere else
  (`DocumentApi.enactLaw`), while the law's pack holds the old text in git; the next merge that touches it finds two laws.
  The vote is its reviewer.

### ⭐⭐ A pack says plainly what is what (2026-12-31)

✅ **Built** (the pack-folders build). The live rule: [content-packs.md § The shape of a pack](../../subsystems/content-packs.md).

The owner: *"I don't think I want our entire content pack structure based on naming conventions. we should be explicit about
what gets filed where. Looking at this I would have no idea what's what."*

**Today** the installer sorts by folder name: `src/` is code; a folder named for a document kind (`recipes/`, `msh/`, `law/`)
holds documents; anything else under `content/` is a row. A document in the wrong folder silently becomes a row. Rows carry
their whole path (`content/world/lounge/agent/tolla.yaml`) and documents do not (`content/msh/last-call.msh`). Counted
2026-12-31: 3,617 of 3,844 rows say what they are (`class:` or `extends:`); **18 of 3,265 documents say their kind**.

```
daves-bar/
  pack.yaml                          who, what it needs, its root
  content/agent/tolla.yaml           the content tree
  documents/martini.recipe.yaml      the document tree
  documents/last-call.msh.yaml
  source/agent/tolla.ts              the source tree
```

- **Three folders, one for each tree [PROPOSED]**, with the names the game uses. Every path in them is relative to the
  pack's root.
- ⭐⭐ **A document's kind is in its file name, and every document is YAML [the owner]:** *"I dunno if I want msh scripts having a
  different convention than any other doc. I think we want something like last-call.msh.yaml and there's always a packet of
  data around the script for whatever. the same would work with any document 'kind'."* The script goes in `source:`, as the
  store already keeps it, and may then say what it is for.
- ⭐⭐ **The folder and the name carry the record's path and kind; the file holds the data** (owner, later on 2026-12-31). The kind is never inside the body. The
  folder is the address, and an author arranges folders as they like. In the editor a person edits the body, and the interface asks for the rest.
- *Follows:* a wiki page is `<slug>.wiki.yaml`, with no exception for long prose.
- ⚠ An error in a script counts lines from the script, not from the file.
- Mechanical, and of a piece with relative paths and the pack reorganization.

### When it commits: when you commit it **[DECIDED — the owner, 2026-12-31]**

*"I think people just need to be diligent about committing I dont think we need to do it for them … it sounds like a lot of
machinery just to get people to commit their code."* (This replaces "commit when I stop", from earlier the same day.)

- **Every save is written to disk.** That is all a save does. Nothing in the game commits for anybody, and nothing prompts.
- The files show what is not committed, as any editor does. A publish names a commit, so there has to be one.
- **Your own files, outside any pack** (`documents/login.msh.yaml`), are in your repo and ship to nobody. A folder with a
  `pack.yaml` is a pack.

**Working in two places [PROPOSED].** The same repo is cloned on the author's machine and in their home on the server.
- When their repo moves and nothing is unsaved in the game, the home follows.
- When both have moved, nothing is merged for them. The game's work goes to a branch of its own, they are told, and they
  settle it as they like.
- A publish names a commit, so what is live is never in doubt.

### A home without git is not kept **[DECIDED — the owner, 2026-12-31]**

*"I would also wanna make sure that people understand a homedir without git is ephemeral until you clone an actual repo. we
make no guarantees about what we keep on disk."*

- Everybody has a home and may write in it. Until a repo is cloned there, it is a scratchpad: it may be gone tomorrow, and
  nobody owes it back.
- **It is said where the work is, not in a page of terms** *(proposed)*: beside the files, *Not saved anywhere else. Link
  GitLab to keep this*; once, in plain words, the first time somebody writes there; and again before anything is published,
  since a place needs a repo behind it.
- Linking later takes what is there and commits it. Nothing is lost by having started without.
- **With git too, the disk is only a working copy.** What is committed and pushed is kept, by GitLab. What was written since
  the last commit is not, so committing is on the author, as it is everywhere else.

### Dave's Bar **[DECIDED — the owner, 2026-12-30]**
*"I want to approve all changes to my own bar area, that's the point of making it mine and not something built by committee.
but I want it to ship in the same pack as the lounge, which is run by the lounge committee."*

- ⭐ **One pack may hold ground with different holders.** The pack is what ships; title is who says yes. *(Corrects an earlier
  claim that a pack has one owner. A manifest already claims several extents, each with its own holder.)*
- **So the files stay where the lounge's are**, and the owner works on them from a home like any contributor.
- **A change is asked of whoever holds each path it touches.** One that touches both needs both.
- ⚠ The bar's rows are mixed in with the lounge's (`/world/lounge/agent/tolla`, `/world/lounge/thing/bar-counter`). To be
  subdivided they need ground of their own, `/world/lounge/bar/…`.

### Who a commit is by
| | author | committer | pushed by |
|---|---|---|---|
| from your own machine | your email | you | you |
| in the game | `<playerId>@saxonberg.local` | Saxonberg | the game's account, which they let into that repo |

Both lead to a character: the id directly, an email through the linked GitLab account (provenance.md). Whoever accepts a
change is its reviewer, never its author. ⚠ Anybody can type anybody's email into git, and lines are votes, so an author is
checked against the linked account that pushed. ⚠ Committing from the copy the game runs should be for emergencies only.

## 9. ⭐⭐ The crossing: restart one parcel, not the game (2026-12-30) **[the frame is the owner's; the steps PROPOSED]**

The owner: *"you're describing like individual lifecycle for parcels … I can shutdown just one parcel, update its content
packs, and then stand it back up with the new code/content, the same way we'd do if there were a real shutdown except the
game never stops."*

`publish <pack>`, from a home or a studio, does one of two things, and says which before it starts:

- **In place**, for what `pack sync` already carries: changed rows reach every standing copy, owned ones included; a row
  edited live opens a conflict; a dropped row somebody keeps stays for them.
- **A parcel restart**, for the rest: rooms that go or move, and code. ⭐ Standing objects keep the code they were made with
  until a reboot; torn down and stood up again, they come back on the new.

| the whole game (live-ops) | one parcel | ships |
|---|---|---|
| sign-in closes | `title offline`: every way in refuses | ✓ |
| the countdown | the same lines, to those inside | to be scoped |
| acts end with `restart` | theirs only | to be scoped |
| the shutdown save | what is kept in the extent | to be scoped |
| the process ends | the extent's rooms, people and things are destroyed | one at a time, as eviction |
| new code and rows | that pack | `pack sync`; code reload |
| the boot list | that pack's own `boot:` | ✓ per pack |
| the world opens | `title publish` | ✓ |

- **People inside** are walked out of the front door at zero. Somebody signed out in there wakes inside once it is back, or
  at the entrance if their room has gone.
- **People who live there** come back as themselves, remembering ([authoring-walkthroughs-slate](./authoring-walkthroughs-slate.md) § B).
- ⭐ **Hooks for the author:** the place is about to close, and it has opened. Tolla rings the bell; the new back room is a
  grand opening. Today an object has `onCreate` and `onDestruct`, and a place has neither moment.
- **Before it starts** it lists people as well as rows: who is inside, what they own that will change.
- **Now, or when it is quiet**, as `reboot at quiet` is.
- **Undo** is the same thing with the version before. What people did meanwhile stays.
- **Who says yes:** whoever holds each path (§ 8). On your own land, you. Today only the executive may sync a pack.
- ⚠ **Systems cannot do this.** Nobody turns off the water for one parcel. They wait for the whole game.

⭐ **One routine, five uses:** publishing · trying a pack in a sandbox (the same stand-up at another root) · a place closed in
an emergency · a receiver taking over · a version struck by the court.

**Things people own change with the version**, better or worse ([content-authority-slate](./content-authority-slate.md) § 9).

### ⭐⭐⭐ The test **[DECIDED — the owner, 2026-12-31: "yeah that's the test, write it down"]**

> **A stranger opens their first place, and nobody else in the game notices anything except a new door.**

**How far off it is** *(read in the code 2026-12-31; then tried the same day, § *The hut* below, which corrects two rows)*. Nearer than it looked, for a place with no code of its own:

| a new place needs | today |
|---|---|
| to be found | ⛔ packs are found among the server's installed packages, so a new one means an install and a restart. ✅ But `PackApi.sync` already takes a **folder** to read a pack from, and then asks nothing of the installed ones. No command offers it |
| its ground, groups and titles | ✅ granted first, by the same sync |
| its rooms, people and things | ✅ written, and loaded when somebody first reaches for them. Content is not meant to start with the world at all |
| its commands, recipes and other lists | ✅ the sync tells each list what changed |
| its scripts | the box: text, handed over |
| **a way in** | the neighbor's yes (pipeline-edge-cases § 19) |
| to be there after the next restart | ⛔ the start-up looks only at installed packages; it has to read the homes and studios too, from the versions said yes to |

So: publishing a first place is a sync from the author's folder at the version that was approved, and a list of such folders that
the start-up reads. **Try it first with a hut**: one room, one lamp, one person, one door, put into a running game with somebody
standing next door. What breaks is the work.

⚠ A pack that ships TypeScript for the platform's side is not this. It is engine code and goes the engine's way.

**The hut** *(build-2, branch `spike/hut`, never merges; times are sizes, other builds were running)*. One room, a lamp, a person, a
recipe, an emote and a house rule, in a folder outside the repo, put into a running game.

- **It went in without a restart, and was there after one.** Both ⛔ rows above were wrong: rows live in the database, so a list
  at the start-up is only for picking up newer versions.
- **The neighbor's yes works today**: they save their own room with the new way in it.
- **What broke**, worst first: only the executive may, and no command takes a folder · **the whole game stops for 4 to 6 seconds** when
  the pack is told of the others, which it must be to use a shared row (reading every pack from disk; alone, 0.16 s) · the
  second publish is refused, since the first gave the ground to a group with nobody in it · a thing added to a standing room
  never arrives until a restart, and it says it did · a changed row undoes what players did (a lit lamp went out) · taking the place away strands whoever is inside, silently · the neighbor's door then breaks, and does not mend when
  the place comes back · closing the ground moves people out and tells them nothing.
- **The neighbor saw nothing**, not even the door, until they next looked. The hut's emote worked for everybody at once.
- *Not tried:* scripts, and cooking the recipe.

## 10. Asking for ground **[PROPOSED 2026-12-30, in conversation]**

A pack that runs in a home still needs somewhere to stand. Today title comes from a holder who divides what they have
(`title subdivide`, `title transfer`), or from the world by an act of the legislature each time (Title Act 0.2, Access Act
3.5). ⚠ Title Act 0.4: nobody may look up who holds a parcel but their own, so nobody can find out whom to ask.

- **The floor votes an office a budget of ground to hand out**, once (*the hill country, up to forty villages*). What would
  change everybody's world still goes to the floor. The owner wanted room for both. Which office: the Minister of Trade is
  the lean, since what is in the ground is theirs; not ruled.
- **The request comes with the place.** It already runs, so whoever decides goes and walks around in it: *go look · yes ·
  yes, but smaller · no, because …*
- **A no gives its reason**, and the court may have it looked at again.
- **Law owed:** who holds a parcel may be read · the budget of ground.

## 11. Fixing it on the live box (2026-12-31)

The owner: *"probably big builds the way we're doing now but I might start using the mcp against the live box to make fixes if
I have a good way to make sure those changes save back to the main repo."*

⚠ **Today they do not.** A content edit on the box lives in its database alone. The row then reads as *edited live*, and the
next merge that touches it opens a conflict for somebody to settle. (Code has `git publish`.)

- **A live edit is always a file [PROPOSED].** The file is written first and the row installed from it, as in a home (§ 8).
  Then content is protected as code already is: a deploy that would touch an uncommitted file waits and names it (live-ops § *A
  live edit is never overwritten*). Committing it is on whoever made it, as everywhere (§ *When it commits*). *(This said "always
  a commit" until the owner ruled that the game commits for nobody.)*
- **Content** is live at once. **The engine** is not: it goes as a merge request, through the tests, to `live` (§ 7).
- Big builds stay as they are.

**The automaton may hold the pen [the owner]:** *"we also have the automata design which is our general purpose LLM helper that
watches your session, and it could be used for the wizard's pen as well, there's nothing that stops it other than token
budget."* It has seen just what its person saw, so *he wouldn't say that* needs no explaining.
[automata-slate](../engine/automata-slate.md) § 3 holds that it only ever speaks, which is what lets it be promised not to
cheat. *Proposed:* that stands for its person as a mortal. As a wizard, it may also write a **draft**, with their pen and on
their ground, and they say yes. Authoring runs on the author's own tokens
([llm-economy-slate](./llm-economy-slate.md) § 5a).

