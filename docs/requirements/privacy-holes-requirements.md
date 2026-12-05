# Privacy holes — requirements

**Kind:** refactor/sweep (security)
**Leads from:** kernel. **First consumers:** the verbs that already promise these audiences (`cat`, `ls`, `bank
statement`, `standing`, `score`, `chronicle`, `competence`, `poll`, the CMS) and the economic-bootstrap papers (a member's
Arrival Note at `/home/<key>/papers/…`).
**Scope estimate:** about 7 waves · 14 blocking-drive steps · platform pack only. One shared mechanism changes: who may
read a person's data. The plan owes a census of its callers.

Every piece of a person's data already has a promised audience. Today the promise is kept by the **command** that shows
it: `bank statement` shows only your own money, `chronicle` refuses another player's history. The reads underneath
answer anyone who asks. Any other route walks past the promise: `cat` and `ls` on a path, a wizard's `eval`, a pack's
code. Since the platform's labor is community authors writing code, that is the threat model that matters. This build
moves each promise to **where the data is read**, so every route keeps it. **It invents no new audience.** Each one
below comes from a ruling that already exists. Seeded by
[collection-survey § Findings](../slates/platform/collection-survey.md) 7, 8, 9 and
[data-and-backups-slate](../slates/platform/data-and-backups-slate.md) § 9 item 2. It is build 1 of that slate's
tech-debt order.

⭐ **Reopened 2026-12-05: readers as a setting.** The owner: *"we need to support all models. Sometimes books are
public and sometimes they're private … we need a mechanism for people to configure permissions across their entire
branch of the tree however they see fit."* So the documents half is not a hard-coded rule. **Whoever holds title over a
path sets who may read it**, inherited down the tree and overridable per folder. The defaults change nothing but the
homes. This is the "audience declared as data" that data-and-backups § 9 item 2 deferred, arriving here because it is
needed now (owner: *"if it fits into the build do it now"*).

⭐ **And privacy as player settings.** The owner: *"I definitely don't want to marry privacy settings to the profile
command … privacy settings should be their own thing"*; *"I don't know why this isn't just a series of player
settings."* What others may see **about you** (history, competence, standing, renown) is a set of `privacy.*` player
settings, keyed by the data and not the command. The precedent `privacy.showStatus` ships today. `privacy` is a front
door that lists and sets them; `settings` reaches the same keys.

## What already exists

- **Documents.** The document tree has title-based ownership (`AccessApi.canAtPath`; document-store.md, parcel.md).
  **The CMS already enforces a read rule:** a person may read their own home, any path they hold title over, and any
  tree whose zone is marked public (the wiki floor). The shell does not. `cat` on a path with no template falls through
  to a document read, and `ls` lists every document under a path, both with no reader check (survey finding 7). The
  write side is already gated: the row `document-access-denied` reads *"You hold no title over {{ path }}, so you cannot
  write there."*
- **Money.** `bank statement` shows only your own account. A house's books and the reserve's audit are each read through
  their own seat's verb. The ledger, contract and note reads underneath take no reader (finding 8).
- **Standing.** The profile card shows your renown band to anyone. Your own `score` adds Play, Make and Fund. The event
  logs behind those figures (who heard whom, who visited whose place, who made what) are shown to nobody, but their
  reads take no reader (finding 8).
- **History.** `chronicle` and `competence` refuse another **player**: *"a person's own history is theirs to tell"*
  (chronicle.md). An authored character's history is public. The transcript is private unless presented (owner,
  2026-11-16). The reads underneath take no reader.
- **Ballots.** votes.md: on a secret vote, nobody may *ever* learn who voted how. That is enforced only by what the
  results show. The stored row holds the voter beside the answer, so any copy taken during a vote reveals it (finding 9).
  The ballots are deleted when the vote closes, so nothing can be recounted.
- **Refusal rows** already exist for neighbors: `calendar-not-yours`, `court-case-evidence-private`, `poll-not-yours`.

**Therefore what is genuinely new here is:**
- **readers as a setting** on any titled path, set by its title holder (`title readers`), inherited down the tree;
- **`privacy.*` player settings** for what others may see about you, and the `privacy` front door over them;
- **a home is its member's alone.** Holding title over the `/home` root (the executive) confers no read inside a
  member's home;
- **screening what is written into homes** (the host filter, flagging for moderators) and **`mod inspect`**, a
  moderation act that opens one home with a stated cause, on the record;
- the read-side document rule, applied to every route;
- the same reader check on the money, standing and history reads;
- a ballot store that cannot link a voter to an answer;
- one new refusal line for reading a document that is not yours.

One new subcommand, `title readers`, on an existing noun; one new verb, `privacy`; a family of player settings,
`privacy.*`, beside the shipped `privacy.showStatus`.

## Goals

- A person's documents, money, standing logs, chronicle and transcript are readable only by the audience already
  promised, **by every route**: commands, `cat` and `ls`, a wizard's `eval`, a pack's code.
- The world's own machinery still reads what it needs: scoring passes, payroll, the reserve's audit, the nightly wipe,
  an institution's seat view. Its reads are not a person's reads.
- Public data stays public, unchanged: the wiki, the law, the press, an authored character's history, the public card.
- A secret ballot is secret where it is stored. A closed vote's unattributed answers are kept, so its totals can be
  recounted.
- Your own reads are unchanged.
- **A title holder decides who reads their branch:** private, public, or private plus named people and groups. Set on
  any folder they hold, it covers everything beneath until a deeper folder sets its own.
- **A person decides what others see about them:** history, competence, standing and renown, each public, contacts,
  private or a named contact list, read by every command that shows it.
- **Nothing changes until someone changes it.** Homes default to private, and every other titled branch (a business's
  books, a guild's records) defaults to public, as it reads today.

## Non-goals

- **Presenting a transcript** (making "private unless presented" usable) → classroom-and-credential slate.
- **Secrets in backups** (IP addresses, emails, token ciphertext) → build 5, the archive (data-and-backups § 7).
- **Audience on non-document data** (ledger fields, standing figures) **declared as data, for the federated Record** →
  data-and-backups § 9 item 2, with the integrity build. This build makes the **document tree's** readers a setting;
  the other reads enforce today's fixed audiences.
- **Delegating write access** (*"let my clerk file papers"*) → a later build. Writing stays title-based, as today.
- **Features that require public books** (selling shares to the public, public contracts) → each feature's own build.
  This build provides the readers setting a feature can ask about; no feature refuses on it yet.
- **New audiences** (letting a lender read your ledger, making standing logs public) → nowhere, deliberately. Each is a
  values decision for its own conversation.
- **A recount verb** → the first build that needs one (the court's appeals). This build keeps the ballots a recount
  would read.
- **Choosing a vote's secrecy, method, threshold or quorum** → separation-of-powers-slate § 7v, the legislature build.
  This build makes each secrecy mode's storage honest; no command offers the choice yet.
- **Other people's words in evidence and frames** (survey finding 14) → data-and-backups § 8, the federated Record's
  hard parts.

## Placement

Kernel, platform pack. The audiences are the kernel's: documents, the bank ledger, standing, chronicle and transcripts,
and votes are all kernel subsystems. **A second instance needs no code.** Any document under a home or a titled extent,
and any account or vote, is covered by the same rule.

## Collisions

- **Members' homes** (`/home/<key>/…`): papers, Arrival Notes, instruments, calendars, maps and receipts live there. The
  economic-bootstrap drive lists `/home` and tries each home's papers until one opens. It still works: every folder is
  listed, and only the reader's own opens.
- **The CMS:** already enforces a documents rule. It and the shell now both read the readers setting.
- **Businesses' and guilds' books** (receipts, bills of lading, cap tables, power ledgers), under their own titled
  paths: readable by path today; still public by default, and their holder can now close them.
- **Public trees** (`/wiki`, the law, the press, published releases): must stay readable to everyone.
- **Institution seats:** a house's books (`house` verbs), the reserve's dashboard and audit, the court clerk, moderators
  reading evidence. Each reads through its seat; nothing here may refuse them.
- **Scoring and payroll:** they read every subject's logs as the world, not as a person.
- **`poll` and the jury:** the results each shows are unchanged.

## The surface

### The command sheet

| command | what it does |
|---|---|
| `title readers <path>` | shows who may read `<path>`: its readers, and where that setting comes from (set here, or inherited from a folder above) |
| `title readers <path> <private\|public>` | sets the readers of `<path>` and everything beneath it, for a path you hold title over |
| `title readers <path> --allow <who>` | adds a person or a group to a private path's readers |
| `title readers <path> --deny <who>` | removes them |
| `title readers <path> --inherit` | clears this folder's own setting, so it takes its parent's again |
| `privacy` | lists what others can see about you, kind by kind, with each setting |
| `privacy <kind> <public\|contacts\|private\|list:<name>>` | sets who may see that kind (`history`, `competence`, `standing`, `renown`) |
| `mod inspect <name> "<cause>" [--for <length>] [--report <#>] [--rule <n>]` | **a moderation seat's act:** opens that member's home to the acting seat for a time, with a stated cause; recorded in the moderation record, the member told, contestable in court. `--entry <#> --lift` closes it early |
| `privacy status <anyone\|contacts+>` | sets the shipped `privacy.showStatus` (engaged or idle, on `who` and your card); its values are unchanged |

Every other verb is unchanged and now answers the same way by every route. Doctrine: one view, one word (`title`); an
institution's act is a subcommand of its noun (`title readers`, beside `title publish` and `title transfer`); a fork
is an option, never an imposed choice.

### How a person gets the verb

`title` is already every person's (as `title transfer` is). `title readers <path>` works for anyone, because who may read
a path is not itself secret. **Setting** readers works only where you hold title: a member over their home, a
proprietor over their business's branch, a group's managers over its branch. Anyone else gets *"You hold no title over
<path>."* `cat` and `ls` are unchanged; whether a read is allowed is now the data's rule, not the verb's.

`mod inspect` comes with `mod`: only a seat that moderates may use it, and only where its policy grants the act (the
Constabulary realm-wide at launch, as with `mod mute`). Anyone else is told what `mod mute` tells them.

`privacy` is **innate**: every person has it, from anywhere, as they have `settings`. It sets only your own. A guest has
nothing to set and is told so.

### The transcript

Another player tries your papers:

```
> ls /home
/home/71ab-them
/home/9f2c-me
…

> ls /home/71ab-them
You hold no title over /home/71ab-them, and it is not public.

> cat /home/71ab-them/papers/arrival-note
You hold no title over /home/71ab-them/papers/arrival-note, and it is not public.
```

Your own, unchanged:

```
> cat /home/9f2c-me/papers/arrival-note
An Arrival Note
…
```

A public tree, unchanged:

```
> cat /wiki/guide/new-here
path:  /wiki/guide/new-here
…
```

Setting readers on your own branch:

```
> title readers /home/9f2c-me
Readers of /home/9f2c-me: private — you (the default for a home).

> title readers /home/9f2c-me/journal public
/home/9f2c-me/journal and everything in it can now be read by anyone.

> title readers /home/9f2c-me/journal --inherit
/home/9f2c-me/journal now follows /home/9f2c-me: private.
```

A proprietor closing their books, and letting one outsider in:

```
> title readers /world/terminus/general-store/papers
Readers of /world/terminus/general-store/papers: public (the default).

> title readers /world/terminus/general-store/papers private
/world/terminus/general-store/papers and everything in it can now be read only by the general store's proprietor and staff.

> title readers /world/terminus/general-store/papers --allow Wren
Wren can now read /world/terminus/general-store/papers.
```

Taking a reader back off, and the other settings' lines:

```
> title readers /world/terminus/general-store/papers --deny Wren
Wren can no longer read /world/terminus/general-store/papers.

> title readers /home/9f2c-me private
/home/9f2c-me and everything in it can now be read only by you.

> title readers /guilds/lantern/records private
/guilds/lantern/records and everything in it can now be read only by the Lantern Guild's members.

> title readers /world/terminus/general-store/papers
Readers of /world/terminus/general-store/papers: private — the general store's proprietor and staff, and Wren.

> title readers /home/9f2c-me/journal --allow Wren
/home/9f2c-me/journal is public, so anyone can already read it.

> title readers /home/9f2c-me/journal --allow Nobodyhere
There is no person or group called Nobodyhere here.
```

Someone who holds no title there:

```
> title readers /world/terminus/general-store/papers public
You hold no title over /world/terminus/general-store/papers.
```

Your privacy settings:

```
> privacy
What others can see about you:
  history      private    your deeds (chronicle)
  competence   public     your competence bands (competence, your card)
  standing     private    Play, Make and Fund
  renown       public     your renown band (your card)
  status       anyone     engaged or idle (who, your card)
Set one with: privacy <kind> <public|contacts|private|list:<name>>

> privacy competence list:employers
Your competence can now be seen only by the people on your list "employers".

> privacy history public
Your history can now be seen by anyone.

> privacy standing contacts
Your standing can now be seen only by the people in your contacts.

> privacy renown private
Your renown can now be seen only by you.

> privacy competence list:rivals
You have no contact list called "rivals".
```

A guest:

```
> privacy
A guest has no privacy settings to keep: nothing about a guest is saved.
```

Another player reading what you keep private:

```
> competence Wren
Wren keeps their competence private.
```

A constable inspecting a home, with cause:

```
> mod inspect Wren "reported: a page of threats filed in their home" --report 12
Opened Wren's home to the Constabulary for 1 day: "reported: a page of threats filed in their home". Entry 41.
Wren has been told.

> cat /home/71ab-wren/notes/page-3
…
```

The member, at once or at their next sign-in:

```
The Constabulary has opened your home to inspect it, until tomorrow 14:20, because: "reported: a page of threats filed
in their home". Entry 41. You may contest it: court contest --entry 41 <your statement>.
```

If Wren is signed out, the constable is told *"Wren will be told at their next sign-in."* With no cause:

```
> mod inspect Wren
Say why: mod inspect Wren "<cause>".
```

The public moderation log (`conduct log`), in its shipped sentence form. It never names the person, and says "a home",
never whose:

```
#41 · 5 Dec · the Constabulary opened a home to inspection, uncited for 1 day
```

In the court, an inspection reads as an **inspection of a home** (its docket line and verdict use those words, as a mute
reads as a mute).

A document saved into a home (through any route that writes documents, such as the CMS) that trips the host's filter
saves normally, and files one flag for moderators. A home with a filter flag still open files no second flag. In a
constable's queue (`mod queue`), in its shipped form:

```
#13 · 14:05 · flag · about a home (Wren's) · the host filter · no rule cited
```

A wizard's code reading another player's money (from `eval`):

```
> eval BankingApi.entriesFor('<their account>')
You may read only your own accounts.
```

…and their own reads as before. The same refusal shape applies to another player's standing logs, chronicle and
transcript entries, contracts and stakes:

```
You may read only your own standing.
You may read only your own history.
```

(The exact phrasing is set per row in the plan's reason-row table. Each says *whose* it is and never names the other
person's data.)

Votes, unchanged for players. Except that on a **secret, final** vote (none exist yet; the legislature opens them), a
second ballot is refused:

```
> poll vote 7 2
Your ballot on this vote is already cast, and a secret, final ballot cannot be changed.
```

Today's votes:

```
> poll 3
"Should the bar stay open late?" — closed. Yes 7 · No 2.
```

### What others see

Nothing. A refused read is told only to the reader.

### Names

**readers** (a path's readers: who may read it) and its three settings, **private**, **public** and **inherit**.
**privacy** (the verb and the `privacy.*` settings), with the kinds **history**, **competence**, **standing**,
**renown** and **status**, and the values **public**, **contacts**, **private** and **list:<name>**. One new
refusal row for documents. The read refusals reuse the "not yours" family
(`calendar-not-yours`, `court-case-evidence-private`).

### Defaults and settings

- **A home** (`/home/<key>`) defaults to **private**: its member, and whoever the member allows.
- **Every other titled branch** defaults to **public**, which is how it reads today.
- **Private** means the title holder plus those who hold the branch with them: a business's proprietor and staff (its
  employees), a group's members, plus anyone named with `--allow`.
- A folder's setting covers everything beneath it until a deeper folder sets its own. `--inherit` clears it.
- **Folder names are never private.** A listing shows the folders, and their contents follow their readers.
- **`--allow` names** a person who is in the world, or a group by name. Naming someone offline waits for an offline
  name lookup, which nothing has today. A group's branch is set by its owner and admins.
- **A business's branch** is its own path (its papers under the business's record), held by its proprietor. That is not
  the ground it stands on, which may be titled to a town.
- **The changeable ballot's limit** (the host could learn an open vote) is stated in the votes documentation and the
  ballot store's schema doc. No command opens a vote by mode yet.
- **A home's readers never include whoever holds the `/home` root.** That title (the executive's) is administrative:
  it mints homes. A home is read by its member, whoever the member allows, and a moderation seat during an inspection.
- **`mod inspect`'s length** defaults to the setting `moderation.default.inspect` (`1d`), with the same length grammar
  and two-week hold backstop as `mod mute`. `--lift` closes it early.
- **Screening** runs the host's filter over what is written into a home. A hit does **not** refuse the write (the
  filter's own line governs shared spaces). It files an automod flag in the moderation queue naming the home, which is
  cause for an inspection.
- **One default changes what players see:** the profile card today shows a recognized player's prologue and latest
  deeds. Under `privacy.history` private, it stops until the player sets `privacy history public` (owner, 2026-12-05:
  *"private by default is fine"*).
- **`privacy.*` defaults otherwise keep what is shown today:** `privacy.history` private, `privacy.competence` public (the card
  shows bands today), `privacy.standing` private, `privacy.renown` public. `privacy.showStatus` keeps its shipped
  values (`anyone` · `contacts+`). **contacts** means people in your contacts; **list:<name>** means the people on that
  named contact list (`contacts`).

### Costs and who may

- **A person** reads what is theirs, what is public, and any path whose readers include them.
- **A title holder** sets the readers of what they hold. No one else does, and no wizard exemption applies.
- **Each person** sets their own `privacy.*`. No one sets another's.
- **A moderation seat** whose policy grants `inspect` may open one home at a time, with a stated cause, for a length.
  Every inspection is an entry in the moderation record and the public log, and the member is told and may contest it
  in court. No office, the executive included, reads homes otherwise.
- **The world's machinery** reads everything it needs, as itself.
- **An institution's seat** reads its own books and its own record (a house's books (`house book`), the reserve's audit, a court's
  docket).
- **A wizard** gets no exemption. Code trust is the right to *author* TypeScript, not a read grant (access.md: *"a new
  `isWizard` check anywhere else is wrong by shape"*).

### What happens on its own

Nothing new. The nightly wipe, scoring passes and payroll keep reading as the world.

### The author's surface

- ⭐ **Raw persistence is closed to `eval`.** Today `eval PersistApi.find('bank_ledger', {})` answers and walks around
  every gate. A wizard's code can no longer reach the database directly, for reads **or writes**; it goes through the
  Apis, which apply the rules. Found by the plan; the owner was told it also closes raw writes.

- An author's code that reads another player's data now gets a refusal it can catch, instead of the data.
- A pack's own machinery reads as the world only where it already runs as the world, at its own establishment and
  ticks, never on a player's command.

### The screen

None. The CMS already behaves this way.

## Surface decisions

- **The audiences are the existing rulings** (owner, 2026-12-05: *"sure that works"*). Documents follow the title model
  the CMS enforces. Money is self plus institutions through their seats. Standing is the public card plus your own
  digest, with the logs yours alone. A player's chronicle and transcript are theirs alone, an authored character's are
  public. Ballots are never attributable.
- ⭐⭐ **Readers are a title holder's setting** (owner, 2026-12-05: *"sometimes books are public and sometimes they're
  private … we need a mechanism for people to configure permissions across their entire branch of the tree however they
  see fit"*; *"yes this is right … do it now"*). Three settings, **private**, **public** and **private plus named
  people and groups**, set per folder, inherited down the tree. **Defaults preserve today:** homes private, every other
  titled branch public. Some features will need public books (selling shares to the public); each feature states that
  when it is built, and the readers setting answers it. *Rejected:* a full per-action ACL (read, list, write, delegate
  per entry). Writing stays title-based, and delegating writes is its own later build; read audiences are what is
  needed now.
- ⭐⭐ **What others see about you is your own player settings** (owner, 2026-12-05: *"I definitely don't want to
  marry privacy settings to the profile command … they should be their own thing"*; *"why this isn't just a series of
  player settings"*; *"alright this is good"*). `privacy.*` keys, keyed by the data (`privacy.history`, not
  `score.history`), so they outlive any command. The values extend the shipped `privacy.showStatus` (`public` ·
  `contacts` · `private` · `list:<name>`), and named people are the player's own contact lists, so there is no new
  list mechanism. `privacy` is the front door (owner: *"giving them their own CLI can help with usability"*);
  `settings` reaches the same keys.
- ⭐⭐ **A home is its member's alone; illegal content is caught by screening and inspection with cause** (owner,
  2026-12-05: *"someone has to make sure people aren't putting illegal content in their home dir, who does that if not
  the PM?"*; *"both in build 1"*). No office holds a standing read: holding title over the `/home` root is
  administrative. **Screening** runs the host filter over home writes and flags rather than refusing, because the
  filter governs shared spaces and private writing is not policed word by word. **Inspection** is a moderation act
  with a cause, recorded, noticed and contestable, Art. VII §4's *"access to sealed records is gated by due process"*.
  It belongs to the moderation seats, not the PM, because policing content is the Constabulary's job. The operator's
  legal duty sits beneath both: whoever holds the database credentials can comply with a legal demand (the real pen).
- ⭐ **Every secrecy mode is stored honestly** (owner, 2026-12-05: *"we need to support both secret and public
  balloting … we want to, again, support both"*). The store supports three modes:
  - **public:** voter beside answer, by design;
  - **secret, final:** who has voted and the answers stored apart, never joined, unlinkable by anyone, the host
    included;
  - **secret, changeable:** a key-protected link so a voter can change their ballot until close. Its limit, that the
    host could learn an open vote, is stated, and the link is dropped at close.

  **Choosing** among them, and every other way a vote may run, is the legislature's procedure law
  (separation-of-powers-slate § 7v). Not this build. **Today's votes keep today's behavior:** secret, changeable
  until close.
- **Every mode keeps its closed answers for a recount** (lens 7: a contested verdict must be checkable). The voter is
  never kept on a secret one.
- **Wizards get no read exemption** (lens 7, access.md's wizard-axis doctrine: code trust is not a read grant).
- **A folder's name is not private; what is inside it is** (owner, 2026-12-05: *"it should show all the folders for
  the different player ids"*). `ls /home` lists every member's home folder. Listing **inside** another member's home,
  or reading anything in it, is refused with the documents line. A listing never shows the documents inside a folder
  you may not read.
- ⭐⭐ **The check lives in the read itself, never in a command** (owner, 2026-12-05: *"these checks need to be in the
  low level code, not the command controllers … you can't rely on controllers for security"*). The reader is the
  call's own context, never a parameter, so no caller can claim to be someone else. The world's machinery reads as
  the world. A command may still refuse early, for a better message, but nothing depends on it.

## Lens pass

- **1 Pedagogy.** Privacy is taught by the same answer from every route. A rule that holds only in one command teaches
  nothing.
- **2 Expression.** A holder shapes their own branch's readers with no code: an open shop's books or closed ones, a
  public journal inside a private home. Authors still read the world freely and lose only private data, with a
  catchable refusal. A second venue or vote needs no code.
- **3a/3b Immersion and participation.** Nothing changes in the fiction. Participation is protected: a community author
  cannot quietly mine members' money or history.
- **4 Values.** The platform decides no one's audience: each title holder decides their own branch's readers, and the
  defaults keep today's behavior. The fixed audiences (money, standing, history) come from existing rulings. A secret
  ballot means secret.
- **5 Continuity.** The rule lives with the data, so a future verb, app or pack inherits it with no change.
- **6 Economy.** No money moves. Books stay private to their owners, which a market of real businesses needs.
- **7 Governance.** A secret ballot that a copy could unmask would break the jury and every future election. The fix is
  constitutional hygiene. Institutions read only through their seats, which keeps their reads accountable.

## The drive

### Blocking drive

On a fresh test world. Two players: **A** (who has arrived, so has papers) and **B**. A wizard **W** holds code trust and
no title over either home.

1. **instant · player.** A: `ls /home` lists every member's home folder, A's and B's among them. `ls` of A's own home
   lists A's papers. `cat` of A's Arrival Note reads in full.
2. **instant · player.** B: `ls /home` lists A's home folder too. `ls` of A's home is refused with the documents line,
   and so is `cat` of A's Arrival Note. `cat /wiki/…` (a public page) reads.
3. **instant · player.** B: `chronicle A` is refused with *"A keeps their history private."* (the default).
   `competence A` reads, since competence defaults to public. `chronicle` of an authored character (Dave) reads.
4. **instant · staged.** W: from `eval`, reading A's bank entries, A's contracts, A's renown and participation events,
   A's chronicle and A's transcript is each refused. The same calls for W's own records answer.
5. **instant · player.** A: `bank statement`, `standing`, `score`, `chronicle`, `competence` and `wallet` all read A's
   own as before. B sees A's public card (renown band) through `profile A`.
6. **instant · player.** The house's proprietor reads its books (`house book`, `house pnl`, `house payroll`). The reserve's dashboard and audit
   read. The world pays wages at its tick. None is refused.
7. **instant · staged.** A, B and a third player cast a secret `poll` vote. One changes their answer before close, and
   it closes. `poll` shows the totals as before. Read straight from the store (staged), no stored ballot of the closed
   vote links a voter to an answer, and its answers are still there, totaling to what `poll` showed. A staged
   **secret, final** vote and a staged **public** vote are each stored in their own mode: the final vote never joins
   voter and answer even while open, and the public one keeps them together.
8. **instant · player.** A: `title readers` of A's home reads *private*. A sets a folder of A's home **public**. B can
   now `ls` and `cat` that folder, and still not the rest of A's home. A sets it back with `--inherit`, and B is refused
   again.
9. **instant · player.** The general store's proprietor P: `title readers` of the store's papers reads *public*, and B
   can read a receipt there. P sets them **private**: B is refused, P's staff member can still read them, and
   `--allow B` lets B back in. B trying `title readers … public` on the store is refused with *"You hold no title over
   …"*.
10. **instant · player.** A: `privacy` lists the five kinds with today's defaults. A sets `privacy history public`, and
    B's `chronicle A` now reads. A sets it back to `private`, and B is refused with *"A keeps their history private."*
11. **instant · player.** A sets `privacy competence list:friends` with B on that list: B's `competence A` reads, and a
    third player C's is refused. A's card read by C (`profile A`) no longer shows competence bands.
12. **instant · player.** The executive (the founder, holding the `/home` root by default) cannot `cat` A's papers.
    Constable K: `mod inspect A "<cause>"` gives an entry number. K can now `cat` A's papers, A is told with the entry
    and the contest line, and `conduct log` shows the inspection without A's name. `mod inspect --entry <#> --lift`
    ends it, and K is refused again.
13. **instant · staged.** A saves a document into A's home (through the CMS route) containing a host-filter fixture word.
    It saves. K's `mod queue` shows one flag about A's home. A second such save files no second flag while the first is
    open.
14. **restart.** Restart the world. Steps 2, 4, 7, 8, 9, 10, 11 and 12's reads answer the same (readers, privacy
    settings and the inspection record persist).

### Soak drive

None. No step is clock-bound.

## Acceptance criteria

- No player can read another player's documents, or list what is inside another player's home, by `cat` or `ls` or any
  other command. Every member's home folder is still listed by `ls /home`. Their own and public documents read as
  before.
- ⭐ **A command that does not check still cannot leak.** The refusal comes from the read itself, so a route with no
  controller (a wizard's `eval`, a pack's code) is refused exactly as a command is.
- Code run by a person (a wizard's `eval`, a script) cannot read another player's money, standing logs, chronicle,
  transcript, contracts or stakes. It is refused in words, and its own reads answer.
- Institutions and the world's machinery read what they read today, through their seats and ticks, unchanged.
- No stored ballot of a closed secret vote names its voter beside its answer. A secret, final vote never does, even
  open. A public vote keeps voter and answer together. A closed vote's answers stay, and they total to its announced
  result.
- Every refusal is a plain line naming whose data it is, told only to the reader.
- A title holder can make any branch they hold private, public, or private plus named people, and it takes effect for
  every route at once. Nobody else can change it.
- Until someone sets readers, every branch reads as it does today, except homes, which are private.
- A person's `privacy.*` settings decide who sees their history, competence, standing and renown, through every
  command and every other route. The defaults show exactly what is shown today.
- A wizard's code cannot reach the database directly.
- No office reads a member's home by holding the `/home` root, the executive included.
- A moderation seat can open one home only by `mod inspect`, with a cause. That leaves an entry in the record and the
  public log, tells the member, and can be contested. When it ends, the seat is refused again.
- Saving a host-filtered word into a home is never refused, and flags the home for moderators: one open flag per home.
- After a restart, all of the above holds, readers settings included.

## Cross-references

- [collection-survey](../slates/platform/collection-survey.md): findings 7, 8, 9, 14; owner questions 1–5
- [data-and-backups-slate](../slates/platform/data-and-backups-slate.md): § 6 the build order, § 9 item 2
- document-store.md, access.md, banking.md, chronicle.md, advancement.md, votes.md
- Memory: transcripts private unless presented (owner, 2026-11-16)
