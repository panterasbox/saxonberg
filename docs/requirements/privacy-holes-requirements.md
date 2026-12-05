# Privacy holes — requirements

**Kind:** refactor/sweep (security)
**Leads from:** kernel. **First consumers:** the verbs that already promise these audiences (`cat`, `ls`, `bank
statement`, `standing`, `score`, `chronicle`, `competence`, `poll`, the CMS) and the economic-bootstrap papers (a member's
Arrival Note at `/home/<key>/papers/…`).
**Scope estimate:** about 4 waves · 8 blocking-drive steps · platform pack only. One shared mechanism changes: who may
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
- the read-side document rule, applied to every route;
- the same reader check on the money, standing and history reads;
- a ballot store that cannot link a voter to an answer;
- one new refusal line for reading a document that is not yours.

No new verb, option or setting.

## Goals

- A person's documents, money, standing logs, chronicle and transcript are readable only by the audience already
  promised, **by every route**: commands, `cat` and `ls`, a wizard's `eval`, a pack's code.
- The world's own machinery still reads what it needs: scoring passes, payroll, the reserve's audit, the nightly wipe,
  an institution's seat view. Its reads are not a person's reads.
- Public data stays public, unchanged: the wiki, the law, the press, an authored character's history, the public card.
- A secret ballot is secret where it is stored. A closed vote's unattributed answers are kept, so its totals can be
  recounted.
- Your own reads are unchanged.

## Non-goals

- **Presenting a transcript** (making "private unless presented" usable) → classroom-and-credential slate.
- **Secrets in backups** (IP addresses, emails, token ciphertext) → build 5, the archive (data-and-backups § 7).
- **Per-field audience declared as data, for the federated Record** → data-and-backups § 9 item 2, with the integrity
  build. This build enforces today's audiences; it does not make them a declarable vocabulary.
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
- **The CMS:** already enforces the documents rule. The shell now agrees with it.
- **Public trees** (`/wiki`, the law, the press, published releases): must stay readable to everyone.
- **Institution seats:** a house's books (`house` verbs), the reserve's dashboard and audit, the court clerk, moderators
  reading evidence. Each reads through its seat; nothing here may refuse them.
- **Scoring and payroll:** they read every subject's logs as the world, not as a person.
- **`poll` and the jury:** the results each shows are unchanged.

## The surface

### The command sheet

None added or changed. The same verbs now answer the same way by every route.

### How a person gets the verb

Unchanged. `cat` and `ls` are the shell's. Whether a read is allowed is now the data's rule, not the verb's.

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

Votes, unchanged for players:

```
> poll 3
"Should the bar stay open late?" — closed. Yes 7 · No 2.
```

### What others see

Nothing. A refused read is told only to the reader.

### Names

No new names. One new refusal row for documents. The read refusals reuse the "not yours" family
(`calendar-not-yours`, `court-case-evidence-private`).

### Defaults and settings

None.

### Costs and who may

- **A person** reads what is theirs and what is public.
- **The world's machinery** reads everything it needs, as itself.
- **An institution's seat** reads its own books and its own record (a house's books (`house book`), the reserve's audit, a court's
  docket).
- **A wizard** gets no exemption. Code trust is the right to *author* TypeScript, not a read grant (access.md: *"a new
  `isWizard` check anywhere else is wrong by shape"*).

### What happens on its own

Nothing new. The nightly wipe, scoring passes and payroll keep reading as the world.

### The author's surface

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
- **2 Expression.** Authors still read the world freely; they lose only other players' private data, and the refusal is
  catchable. A second venue or vote needs no code.
- **3a/3b Immersion and participation.** Nothing changes in the fiction. Participation is protected: a community author
  cannot quietly mine members' money or history.
- **4 Values.** No new audience is decided here. Each comes from an existing ruling. A secret ballot means secret.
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
3. **instant · player.** B: `chronicle A` and `competence A` are refused as before. `chronicle` of an authored character
   (Dave) reads.
4. **instant · staged.** W: from `eval`, reading A's bank entries, A's contracts, A's renown and participation events,
   A's chronicle and A's transcript is each refused. The same calls for W's own records answer.
5. **instant · player.** A: `bank statement`, `standing`, `score`, `chronicle`, `competence` and `wallet` all read A's
   own as before. B sees A's public card (renown band) through `score A`.
6. **instant · player.** The house's proprietor reads its books (`house book`, `house pnl`, `house payroll`). The reserve's dashboard and audit
   read. The world pays wages at its tick. None is refused.
7. **instant · staged.** A, B and a third player cast a secret `poll` vote. One changes their answer before close, and
   it closes. `poll` shows the totals as before. Read straight from the store (staged), no stored ballot of the closed
   vote links a voter to an answer, and its answers are still there, totaling to what `poll` showed. A staged
   **secret, final** vote and a staged **public** vote are each stored in their own mode: the final vote never joins
   voter and answer even while open, and the public one keeps them together.
8. **restart.** Restart the world. Steps 2, 4 and 7's reads answer the same.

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
- After a restart, all of the above holds.

## Cross-references

- [collection-survey](../slates/platform/collection-survey.md): findings 7, 8, 9, 14; owner questions 1–5
- [data-and-backups-slate](../slates/platform/data-and-backups-slate.md): § 6 the build order, § 9 item 2
- document-store.md, access.md, banking.md, chronicle.md, advancement.md, votes.md
- Memory: transcripts private unless presented (owner, 2026-11-16)
