# The CMS for alpha — a browser of the three trees, the wiki and the reference — requirements

**Kind:** feature
**Leads from:** kernel. The first consumers are the alpha's own players and authors: every player browses the game's content,
code and documents, reads the wiki and the reference in one card, and a newcomer reads a wiki page before signing in.
**Scope estimate:** about 8 waves · 20 blocking-drive steps · packs `platform` and `wiki-starter` · two shared mechanisms change
(the CMS read surface, opened to every player; mixin composition order across 119 classes, landing last) and one is shared with
build-1 (the wiki render pipeline; split agreed, below).

Now that the MCP writes from your own editor, the CMS's alpha job is **reading**. The owner: *"the CMS really just needs to
function as a browser mainly for browsing the three trees and maybe we want to have search too."* This build opens the CMS to every
player, adds search, joins the wiki and the help reference into one card a person can navigate with back, gives every mixin a wiki
page whose reference writes itself, puts wiki pages on the open web for people not yet signed in, makes production always carry
the reference, and makes the published API site navigable and linked to the wiki. It also closes five issues the MCP and live-ops
builds left on the same endpoints (#339–#342, #350), and fixes one canonical order for composing mixins.

Seeds: [cms-slate](../slates/platform/cms-slate.md) (rulings for this build at its end) ·
[api-docs-slate](../slates/platform/api-docs-slate.md) · [wiki-slate](../slates/platform/wiki-slate.md) Q5 and
[wiki-content-slate](../slates/platform/wiki-content-slate.md) § 4 · [mixin-order-slate](../slates/tech-debt/mixin-order-slate.md) ·
[cms-connectors-slate](../slates/platform/cms-connectors-slate.md) (graded mostly built; nothing from it here).
Reuse ledger: [cms-slate § Reuse ledger for the plan](../slates/platform/cms-slate.md).

## What already exists

- **The CMS card** (`cms`, author category): an explorer with three roots — `content`, `source`, `documents` — beside a text
  editor, opened in build mode. Every read and write is already gated per path on the server: source reads are open to any
  signed-in character, documents read by the store's read rule, content rows by title over the path (or a public zone, or your
  own home). The account menu shows **CMS editor** to wizards only — a hint, not a gate: anyone may type `cms` today.
- **Versions on every read, a version named on every write**, and personal access tokens with scopes and an extent (MCP !886).
- **The wiki**: pages in namespaces (`main`, `guide`, `lore`, `snippet`), a typed subject (`kind: mixin` on ten pages in
  `wiki-starter`), the reveal model, components, the `wiki` card titled by its page, a search box (`recall --scope wiki`), and a
  guest floor — guests in the game read and cannot write.
- **Help**: `help <word>`, `help mixin.<Name>`, `help api <Type>[.<member>]`, the `help` card ("the rulebook") titled by its
  topic, derived relations (*confers · requires · consumed-by · composes*). Its mixin, type and Api topics read a reference file
  that **production does not have** — on the box, `help api` answers *"(api index unavailable — run `pnpm docs`.)"*.
- **The inspection card** names the mixin behind each line of `look`; its popover offers `help mixin.<Name>`.
- **The TypeDoc site** on GitLab Pages, a manual CI job, laid out by source file.
- **Neither card has back**; following a wiki link opens another wiki card; links inside help are inert.
- **No public page** on the game server except the maintenance page; the deep-links slate's `/go/...` routes are unbuilt.

Therefore what is genuinely new here is: the CMS for every player, with search and a path argument; one reading card with back
over the wiki and the reference; a stub page for every mixin, with its reference pulled in; composition pages; the inspection
card's click into the wiki; the public `/wiki/...` page with link previews; the reference always present in production; the site's
layout, theme and links; five token/CMS fixes; and one mixin order with its lint.

## Goals

- Every player can open the CMS, browse the three trees, search names and paths, and read what each path lets them read.
- Wiki pages and reference entries read in one card that follows links in place and goes back.
- Every mixin has a wiki page, and every page shows its mixin's reference without anyone writing it.
- A person not signed in can read a wiki page by its URL, and the link previews where it is pasted.
- Production always answers `help api` and the mixin topics.
- The published API site is navigable by subsystem, styled like the client, and linked both ways to the wiki.
- An access token's work stops when the token does; its reads stay inside its scope and extent; every writer respects versions.
- Mixins compose in one canonical order, and a class that departs from it says why.

## Non-goals

- **Editing UX beyond today's text editor** (the room and zone editors, drafts, the publish review gate, inline preview) →
  [cms-slate](../slates/platform/cms-slate.md), beta.
- **Full-text search** inside rows, files and documents → cms-slate (a later CMS build).
- **WebDAV** → [cms-connectors-slate](../slates/platform/cms-connectors-slate.md).
- **The page-card and source embeds, flagging, progress-gated reveals** → [wiki-slate](../slates/platform/wiki-slate.md).
- **Writing the launch wiki's prose** → [wiki-content-slate](../slates/platform/wiki-content-slate.md); this build ships stubs.
- **Rich forum content, the tag-policy table, mentions and `[[link]]` resolution, the post/poll/law embeds** → build-1 (forums).
- **The `/go/...` deep-link family** → [deep-links-slate](../slates/client/deep-links-slate.md); the wiki URL is its own route.
- **The stream's studio** → [studio-slate](../slates/platform/studio-slate.md), nowhere in this build.

## Placement

Kernel (`platform` pack for views, reasons and help; `wiki-starter` for the mixin pages). A private copy of the game wants all of
it: browsing what you build on, the wiki and the reference are what any copy's authors use. A second wiki namespace or a second
mixin needs no code.

**The render pipeline is shared with build-1** (agreed 2026-12-21): build-1 owns the tag-policy table, mentions, `[[link]]`
resolution and their embeds; this build owns the public route and the help-topic transclusion (one input: a help ID), which is the
mixin page's reference block and build-1's help embed alike. Whichever lands second builds on the other.

## Collisions

- **The account menu's CMS item** — wizard-only today; shown to everyone now.
- **The ten written mixin pages in `wiki-starter`** (atmospheric, branded, chattel, combatant, concealable, employed, good,
  hauler, perceptible, propertied) — they stay where they are; a mixin's page is found by its subject, never by its handle.
  `good` and `chattel` both name the Chattel mixin as their subject: **`chattel` is the mixin's page** (owner); `good` is
  re-subjected to the composition it describes.
- **The inspection card's popover chip** `help mixin.<Name>` — replaced by the page.
- **The `help` card's label "the rulebook"** — retired; one card, "the wiki".
- **The `pages` CI job** — its output changes.
- **build-1's forums build** — the render pipeline, as above.
- **No places, objects or NPCs** are touched; nothing here needs light.

## The surface

### The command sheet

| command | syntax | change |
|---|---|---|
| `cms` | `cms [<path>]` | **path argument new.** Opens the CMS card; at `<path>` if given, in whichever tree holds it. A path held in more than one tree opens the card on a search for it. |
| `wiki` | unchanged (`wiki <subject>`, `wiki edit …`, …) | opens the one reading card ("the wiki"); a page opened from inside the card replaces it in place and adds to its back history |
| `help` | unchanged (`help <word>`, `help mixin.<Name>`, `help api <Type>[.<member>]`) | opens the **same** card; its links now follow, in place |

No new verbs, subcommands or options. The card's controls (search box, **Back**, **Open as card**) are buttons that send these
commands.

### How a person gets the verb

- `cms`, `wiki`, `help` — innate, as today; `cms` stays in the author category beside `git` and `config`. What a person sees in
  the CMS is decided per path by the server, never by the verb.
- The account menu shows **CMS** (was *CMS editor*) to every signed-in player.
- The public wiki page needs no verb and no account.

### The transcript

**Browsing** — Wren, a player who holds nothing:

```
> cms
  [the CMS card opens: three roots, content · source · documents]
  content    ▸ wiki · home              (only what Wren may read is listed)
  source     ▸ api · lib · platform · …
  documents  ▸ home · wiki
```

Opening a leaf Wren cannot write shows its text with a **read only** chip in the header (`source:/lib/fire/Hob.ts · read only`).
A save attempt is refused with the line that ships: *"you don't have permission to write there"* (and who holds it).
Nothing open: *"Select a leaf in the explorer to read it."* (was *"… to edit it."*).

**Search** — the box at the top of the explorer, placeholder *"Search names and paths…"*:

```
lambret
  content    /stuff/agent/species/lambret
  documents  /wiki/main/lambret
  source     (none)
```

No match: *"Nothing named or pathed like "lambert"."*. Results open in place on a click.

**A path:**

```
> cms /trade/glass
  [the card opens with content:/trade/glass expanded and selected]
> cms /nowhere
  Nothing at /nowhere in content, source or documents.
```

**Open as card** — a leaf of a kind with its own card (a wiki page, a law, an illustration) shows **Open as card** in the header;
it sends that kind's command (`wiki lambret`, …).

**The reading card** — one card, labelled *the wiki*, titled by what it shows:

```
> wiki chattel
  [card: "Chattel" — the community's prose, then the reference block, then "Composed here by 214 things", then
   "Full reference ↗"]
  [Wren clicks `type.Grade` in the reference block → the card shows "Grade" in place; header shows ‹ Back]
  [‹ Back → "Chattel" again]
> help mixin.Container
  [the same card now shows the Container page]
```

**A stub page** — every mixin with no prose yet:

```
  Container
  Nobody has written about Container yet.  Write it: wiki edit container
  [reference block] [composed here by …] [Full reference ↗]
```

A guest sees the first line and not the invitation, which becomes the shipped guest line on an edit attempt: *"The wiki is
read-only for guests — an edit has to be attributable to somebody who is still here tomorrow. Make a character and it is yours to
write."*

**A composition page** — `subject: { kind: composition, refs: [ContainerMixin, SealableMixin] }`; each member's reference block
side by side, then *"Composed together here by 31 things"*. With none: *"Nothing here composes all of these yet."*

**Inspection** — on `look`, the name of the interface behind a line now opens its mixin page in the reading card (it used to send
`help mixin.<Name>`). The popover keeps the name and summary; its chip reads **About Container**.

**The public page** — `https://<the game>/wiki/main/lambret`, no sign-in:

- The page rendered at the guest floor (spoiler level 0), titled *"Lambret — the Saxonberg wiki"*; its links stay on the public
  site; a footer *"Read this in the game"* (sign-in) and the guest line in place of any edit control.
- An unknown page: *"No wiki page at /wiki/main/lambert."* (a 404 page).
- Link previews where pasted (Discord included): the page's title and its first sentence; the site's name *Saxonberg*.

**Help in production** — `help api` lists the Apis, as in development; *"(api index unavailable …)"* no longer appears on the box.

**The API site** — navigation grouped by subsystem (each mixin under its `lib/<subsystem>`), in the client's colors and type; a
mixin's site page opens with *"About Container on the wiki ↗"*; the reading card's **Full reference ↗** opens the site's page for
that entry.

**Access tokens** (lines quoted as they ship unless marked new):

- A token is revoked or expires while work it started is waiting (a scheduled step, a running `do` script): the work stops at its
  next step, and the character hears *"Stopped: the token "deploy-bot" is revoked."* / *"Stopped: the token "deploy-bot" expired on
  Dec 30."* **(new)**.
- Through `run`, a read outside the token's extent is refused: *"this token reaches only /trade/glass."*; with `run` and no `read`:
  *"this token cannot read."*.
- A write through any door — the CMS, the MCP, the shell, the Studio, a document save — that lost a race refuses rather than
  overwrites: *"Not saved: changed since you read it (now version 7). Read it again."*.
- Asking for the YAML form of a document or code file is refused, not ignored: *"the YAML form is a content row's; a document is
  read and written as it is stored"*.
- Editing a content row that no one is using yet (no live instance) saves for the path's holder, with *"saved"*; a row many things
  use saves once and all of them get it, *"saved · reloaded"*.

### What others see

None. Browsing, reading and searching are private; a saved edit is seen only as the changed thing, as today.

### Names

**CMS** (menu item and verb, kept); the roots **content · source · documents**; *the wiki* (the one card); **Back**, **Open as
card**, **About <Mixin>**, **Full reference ↗**, **read only**; the public page's title *"<Page> — the Saxonberg wiki"*;
*composition* (the subject kind); help IDs unchanged (`mixin.X`, `type.X`, `api.XApi.member`).

### Defaults and settings

- The CMS opens at its three roots, collapsed, when no path is given.
- The reading card's back history lasts as long as the card; a new `wiki`/`help` command from the command line adds to it.
- The public page always renders at the guest floor; there is no setting.

### Costs and who may

- Browsing: every signed-in player, each path by its read rule (unchanged rules). Writing: unchanged.
- The public page: anyone, no account; level-0 content only.
- The API site: public, as today; republished by the `pages` job.

### What happens on its own

- **Production builds the reference with the Friday release** (CI, kernel and packs, on the release schedule — owner, 2026-12-22); the box fetches the latest, so it may lag master by up to a week; nobody runs `pnpm docs` by hand (owner, 2026-12-21, after the build measured 16+ minutes).
- **The site republishes by the manual `pages` button**, as today (owner, 2026-12-21) — no CI minutes on every merge.
- **A stub page exists for every mixin** the moment the mixin exists; nothing is authored.
- **Token-started work stops** when its token is revoked, expires, or its owner is banned — checked at each step the work takes.

### The law's notes

The wiki's pages belong to its editors (`/wiki`); the reference and site to the code's holder, the Ministry of Engineering. No law
text changes; nothing owed.

### The author's surface

- A wiki author writes prose on a mixin's page; the reference, value classes, composers and the site link write themselves.
- A composition page is a page whose `subject` is `kind: composition` with a list of mixins.
- **Mixin order:** a class composes its mixins in the canonical order (a fixed order where two mixins' order changes behavior —
  six pairs today, each declared with its reason — and a stable order for the rest). A class that needs another order states it,
  with its reason, beside the composition; the lint names any other departure: *"ThermalMixin composes outside SoilableMixin
  here; the canonical order is Soilable outside Thermal (rebaseClocks). Reorder, or mark the divergence with its reason."*

### Who carries it

None — no state of a body or person.

### The examples it ships

- The **ten written mixin pages**, now with their reference blocks: the pattern a contributor copies.
- **One composition page**, `Container + Sealable` (a jar, a chest), chosen because a player meets both on the first chest they
  open and the pair is the clearest case of two capabilities making one thing (lens 1).

### The screen

- **CMS card**: explorer column (search box on top, three roots) · reader/editor pane (header `tree:path`, **read only** chip,
  **Open as card**).
- **Reading card**: header with **‹ Back** and the title; body; for a mixin, the reference block, the composers panel, **Full
  reference ↗**.
- **Public page**: the same page body on a plain site frame with the Saxonberg name, no game chrome.

## Surface decisions

1. **Every player browses** (owner): every player is an author; the server already gates each path.
2. **Search is names and paths, all three trees** (owner); full text later.
3. **Of the wiki tail, only the public page** (owner).
4. **All seven API-docs pieces** (owner), the site and compositions included.
5. **A leaf opens as its stored text, plus Open as card** (owner).
6. **`cms [<path>]` plus a search box; no subcommand** (owner).
7. **Tree names stay content · source · documents** (owner); the `cms` help text is corrected.
8. **Public URL `/wiki/<namespace>/<page>`** (owner).
9. **One card, named "the wiki"** (owner).
10. **The verb and menu item stay `cms` / CMS** (owner), not MCMS: the M marks our languages, and the CMS is a tool.
11. **The site stays on the manual `pages` button** (owner).
12. **`chattel` is the Chattel mixin's page**; `good` is re-subjected (owner).

13. **At /plan (owner, 2026-12-21):**
    - **The reference is built by CI** on each merge that changes server code (about a minute of CI), and the box fetches it
      when it follows master; the site stays manual.
    - **Pack mixins are in the reference** — every capability pack's source is read with the kernel's, so every mixin page has
      its reference block.
    - **`recall` and `query` through a token answer only inside its extent**; with no `read` scope: *"this token cannot read."*
    - **A law leaf's Open as card opens it in the wiki card**, as a reference entry.
    - **Which card opens a document kind is said by the card**, never by the kind row.
    - **A guest sees the CMS item**; opening it answers *"Browsing the game needs a character. Make one and it is yours to
      read."* (drafted; read at review).
    - Wording taken as written: a banned owner's waiting token work stops with **no new line** (the ban was told at the door);
      one mixin nothing composes: *"Nothing here composes Container yet."*; the composition page's handle
      **`container-and-sealable`**; the `cms` description *"Browse the game's content, source and documents"*; a help embed
      missing its topic: *"[wiki: <help> needs a topic]"*.

14. **Wizards cannot read around a gate without breaking a named law** (owner, 2026-12-21): *"patch security holes to a level
    such that working around them is always flagrant and there can be no ambiguity about what law the wizard was attempting to
    break."*
    - **Every read this build adds is decided at the server's gated funnel** before anything leaves it — search, `cms <path>`,
      the public page, the reference, the token reads. Nothing is hidden after the fact in the client or in code an author runs.
    - **The import guard (its own wave):** at runtime the game refuses an import of the server's internals, Node's built-ins or
      the database driver from author-written code (anything outside the platform's own source, `eval` included). Reading around
      a gate then means editing the platform's own code, which takes title over it. A drive step tries such an import and is
      refused.
    - **Access Act 6.1 is amended** to name reading: *"Being a wizard is a trust, not a permission. A wizard writes code only
      within the authority their title and their seats give them, and never to get around a pen they do not hold, or to read
      what the law closes to them, whether or not the platform could stop them."*

15. **Laws in the wiki card** (owner): `help law.<id>` and bare `help <id>` (e.g. `help access-act`) both open it; it shows the
    title, then each provision's number and text in order, a repealed provision keeping its number marked *repealed*; no clause
    details or *cited by* lists; realms' local laws do not get the button; a law has no public web page.
16. **The import guard's refusal** (owner): *"<file> may not import mongodb: the game's own code reads the database, and reading
    around it breaks Access Act 6.1."* (the import named as written; the same form for the server's internals and Node's
    built-ins).

17. **`eval`'s refusal** (owner): *"eval may not import mongodb: the game's own code reads the database, and reading around it
    breaks Access Act 6.1."* **And a lint** against `process`, `globalThis` and the constructor escape in game code outside the
    Api tier (census, then ratchet to zero; a legitimate use moves to the Api tier or carries a marker with its reason), so a use
    that remains is a deliberate escape.

18. **After W0 (owner, 2026-12-21):** the reference is built **nightly** (since 2026-12-22: **with the Friday release**), not per merge (it measured 16 min kernel-only and
    did not finish with the packs in one run); **Open as card on an illustration** opens the subject's card and shows its hung
    image.

## Lens pass

1. **Pedagogy.** Reading the code and rows a thing is made of is how a player learns the capability model; the inspection click
   (*look → which capability said that → what it is*) is the lesson's door, and the mixin page teaches by composition.
2. **Expression.** The ordinary author writes prose on a page that already exists; signatures and composers write themselves; a
   composition page is the bespoke case. Browsing every tree is what an author needs before writing anything.
3. **3a Immersion.** All of this is out of fiction, as the wiki and help are; the only seam is the inspection click, already there.
   **3b Participation.** A player can document a combination nobody planned; a newcomer can read before joining.
4. **Values.** Openness: reading is open by default and private only where a path is someone's; the public page shows only what
   any guest may see.
5. **Continuity.** The reference regenerates with the code, so it never goes stale; pages are about capabilities, which outlive
   classes.
6. **Economy.** Wiki writing is credited content labor, as today. No prices.
7. **Governance.** `/wiki` is its editors'; the reference and site the Ministry of Engineering's; callable == visible keeps
   internals out of all three.

## The drive

Paces: `instant` · `short` · `staged`. Assertions: `player` (player verbs only) or `staged`.

### Blocking drive

1. `instant` `player` — Wren (no title, not a wizard) signs in; the account menu shows **CMS**; `cms` opens the card with three
   roots, each listing only what Wren may read.
2. `instant` `player` — Wren opens a source file: its text, **read only**; a save is refused with the shipped line.
3. `instant` `player` — Wren searches `lambret`: matches in content and documents; clicking one opens it.
4. `instant` `player` — `cms /trade/glass` opens there; `cms /nowhere` answers *"Nothing at /nowhere in content, source or
   documents."*
5. `instant` `player` — Wren opens `/wiki/main/lambret` in documents; **Open as card** opens the wiki card on it.
6. `instant` `player` — An author with title over a path edits a row there in the CMS and saves; the change is live.
7. `instant` `player` — `wiki chattel`: prose, reference block, composers panel; clicking `type.Grade` shows it in place; **Back**
   returns to Chattel.
8. `instant` `player` — `help mixin.Container` opens the same card on the Container stub: *"Nobody has written about Container
   yet. …"*, with its reference block.
9. `instant` `player` — the composition page `Container + Sealable` shows both blocks and *"Composed together here by N things"*.
10. `instant` `player` — `look` at a chest; click the interface name on a line; the reading card opens on that mixin's page.
11. `instant` `staged` — Not signed in: fetch `/wiki/main/lambret`: the page at level 0, a spoiler at level 1 absent, the preview
    tags present, the footer; `/wiki/main/lambert` is the 404 page. A guest's edit is refused with the guest line.
12. `instant` `staged` — Boot a world from a production build (the box's own prepare): `help api` lists the Apis; `help
    mixin.Container` answers.
13. `instant` `staged` — Build the site: a mixin's page links to its wiki page; navigation is grouped by subsystem; the reading
    card's **Full reference ↗** points at an existing site page.
14. `instant` `staged` — A token with `run` and extent `/trade/glass`, no `read`: `run cat /stuff/...` refused *"this token cannot
    read."*; add `read`: refused *"this token reaches only /trade/glass."*; inside the extent it reads.
15. `short` `staged` — A token starts a `do` script that waits; revoke the token; at its next step it stops with *"Stopped: the
    token "…" is revoked."*
16. `instant` `staged` — Read a document through the MCP (version 6); change it with the shell `write`; the MCP write naming
    version 6 is refused with the stale line, and the shell's change stands.
17. `instant` `staged` — Ask the CMS for a document in the YAML form: refused with the line above.
18. `instant` `player` — The holder of `/trade/glass` edits a glass row nothing is using yet: *"saved"*; one many things use:
    *"saved · reloaded"*, and each instance shows the change.
19. `instant` `staged` — Mixin order: save and restore a container with slots and a durable container across a restart; their
    contents and condition come back unchanged (the capture-order pairs).
21. `instant` `staged` — A wizard writes a file in a parcel they hold that imports the database driver (and one that imports
    the server's persistence layer), and runs one through `eval`: each is refused at load; a file with no such import loads.
20. `instant` `staged` — **Restart.** The edited row, a written wiki page and the reading card all read back; `help api` still
    answers.

### Soak drive

1. `span` `staged` — Across a week of the box following master: after each code merge the reference is rebuilt and `help api`
   answers; the public page answers throughout.

## Acceptance criteria

- A player who holds nothing opens the CMS from the menu, browses all three trees, reads what they may and nothing else.
- Searching a name finds it in every tree where it is, and opens it.
- `cms <path>` lands on the path, or says where it found nothing.
- Wiki pages and reference entries read in one card that follows links in place and goes back.
- Every mixin has a page, with its reference block, composers and site link, before anyone writes a word.
- The inspection card's interface name opens the mixin's page.
- A person not signed in reads a wiki page by URL, sees only level 0, and the link previews when pasted.
- On the box, `help api` and the mixin topics answer.
- The API site groups by subsystem, matches the client's look, and links both ways to the wiki.
- A revoked or expired token's waiting work stops with a line saying why; reads through `run` stay inside the token's scope and
  extent; no writer overwrites a newer version; the YAML form is refused off content; a row with no live instance can be edited.
- Every class composes its mixins in the canonical order or says why not; restored containers come back the same.

## Cross-references

- Slates: cms · api-docs · wiki · wiki-content · mixin-order · cms-connectors · deep-links
- Subsystems: [cms.md](../subsystems/cms.md) · [wiki.md](../subsystems/wiki.md) · [help.md](../subsystems/help.md) ·
  [access-tokens.md](../subsystems/access-tokens.md) · [mixins.md](../subsystems/mixins.md) ·
  [card-surface.md](../subsystems/card-surface.md) · [tooltips.md](../subsystems/tooltips.md)
- In flight: build-1's forums (the shared render pipeline)
- Issues: #339 #340 #341 #342 #350
