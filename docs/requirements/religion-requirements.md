# Religion — books, the kit of tropes, and Jeruelism — requirements

> **Status: AGREED** (2026-12-28 — the owner: *"yeah those are all fine, requirements agreed"*). Every description of an
> unwritten chapter still goes to the owner before it ships.

**Kind:** feature
**Leads from:** kernel (first consumer: the Book of Jeruel, in this build; and a shelf of test books, one per kind)
**Scope estimate:** about 9 waves · 26 blocking drive steps · packs: platform, a new religion pack, morality-commons,
compact-law (read only), panterasbox-lounge, test-fixtures · **a shared mechanism changes** (how written things are read)
**Starts after** the food-and-drink build merges: it changes the lounge and adds tropes.

The game gets a real way to read long texts, and its first religion gives it something to read. A **text** can be any
length and shape, and reads the same way on paper and on a phone. **Tropes**, the shared building blocks authors make
stories from, become findable by the people who need them, and documented in the wiki behind spoilers. **Jeruelism**, the launch faith, is the first collection of
tellings built on them. Where your own life has played out one of those stories, your chronicle can point to the chapter.

Seeds: [scripture-slate](../slates/society/scripture-slate.md) (designed) · [trope-book-slate](../slates/society/trope-book-slate.md)
(designed) · [faith-slate](../slates/society/faith-slate.md) §§ 1–9 (designed) · [lounge-slate](../slates/world/lounge-slate.md)
§ *Kinds of room*.

## What these things are

- **A trope** is a situation people keep finding themselves in, with a choice in it. It is agnostic, belongs to nobody, and
  is what stories are made of. Nothing in play announces one; the wiki documents them all, behind spoilers.
- ⭐ **Authors and players are the same people.** The owner: *"we're unifying labor, capital, and consumers under one product …
  you must understand them in order to participate as labor. So unless someone is really just pigeonholing themselves into one
  chamber, the players are going to know all of it. it's just a matter of their own level of curiosity and retention."* So
  nothing here has an authors' version and a players' version. The wiki page is where somebody curious about their own life
  finds out how to write the next story.
- **An ending** is one way it comes out. Some endings are things the game can see a person do.
- **A telling** is somebody's version of a trope, with a point of view. A chapter of scripture is one.
- **A faith** is a collection of tellings and the people who keep it. A second faith tells the same tropes its own way.
- **A text** is the words, however long, and how they are divided. **A copy** is that text in some form: paper, frozen the
  day it was made, or a phone, always current.

## What already exists

- **Reading:** `read` works on anything with writing on it, page by page, as one line in the terminal. Ink needs light;
  raised lettering reads in the dark; a script you do not know cannot be read. Notebooks keep whose hand wrote what. Pages
  tear out.
- **Printed books:** a book can carry a frozen text, as a flat run of pages with no author, chapters or language. One exists,
  in the test content. The live world has none, and no working press.
- **The Constitution** and the acts: numbered provisions whose numbers are never reused.
- **Phone apps:** installed from the Exchange. They give commands; none has a page of its own.
- **Languages:** the trade tongue, which everyone knows, and the hold tongue. Knowing one is yes or no.
- **Tropes:** 32 shipped, all endings, each of which must be something the game can detect. Seven are named in the Standing
  Act as paying Play standing or recording a debt. Nobody holds the pen over them.
- **The chronicle:** a plain line for most tropes that close in your life, naming no trope.
- **Religion:** nothing.

**Therefore what is genuinely new:** a text with structure and a language, separate from its copies; one reading page for
paper and phone; the Books app; parts of a text that are described or missing; a trope's situation as a thing of its own,
which need not be detectable; a faith; and a chronicle line that cites a chapter.

The reuse ledger is in scripture-slate § *Reuse ledger for the plan*.

## Goals

- A person can open a book of any length, find their place in it, and read it comfortably, on paper or on a phone, having
  learned one interface.
- An author can publish a text of any shape, from a pamphlet to a Bible, with no code, and leave parts of it described or
  missing.
- A text in a language you do not know stays closed to you in every form, and a translation lines up with its original.
- Anyone can find the trope they have in mind from either of the acts it pulls between, or from who is in it, and go from
  reading about one to writing with it without leaving the wiki.
- The book holds situations the game cannot yet see.
- Jeruelism exists, and its book feels like a holy book rather than a pamphlet.
- Someone whose life has played out a story they keep can find the chapter that tells it.

## Non-goals

- **Lounge rotation, screens, web games** → [lounge-slate](../slates/world/lounge-slate.md) § *Kinds of room* and
  [screens-and-channels-slate](../slates/client/screens-and-channels-slate.md).
- **Customs and holidays a faith and a culture may share** → [faith-slate](../slates/society/faith-slate.md) § 8b, for a
  culture build after food-and-drink.
- **Churches, clergy, charters, membership** → [executive-slate](../slates/society/executive-slate.md) Part 10, after the
  beta opens content to other authors.
- **Selling, printing and binding books** → [printing-slate](../slates/trades/printing-slate.md).
- **Spellbooks and a cook's own recipe book** → their slates. They should open on this interface.
- **Notes in the margins of a printed book, and private notes in the app** → [printing-slate](../slates/trades/printing-slate.md)
  and the notes app in personal-calendar-slate.
- **A tool that tells an author which tropes a place could play** → [tropes-slate](../slates/engine/tropes-slate.md) § 5.
- **Changing what tropes pay**, including the two paid ones that fail the trope test → a bill.
- **The story bible's Mitra, Pan and Moloch** are untouched, and this faith does not mention them →
  [faith-slate](../slates/society/faith-slate.md) § 9.
- **Learning a language** → [language-slate](../slates/engine/language-slate.md).
- **Any measure of how religious somebody is** → nowhere, deliberately. Nothing counts reading, keeping or believing.

## Placement

- **Texts, the reading page and the Books app are the platform's.** Anyone running their own copy of the game wants books.
- **Jeruelism is a pack of its own**, at `/religion/jeruelism`. A private copy may drop it and lose nothing else. A second
  faith is content, with no code.
- **Tropes stay in the optional morality pack.** No other pack may depend on it, so a book cites a trope by name and reads
  normally when the trope is absent.
- **`/religion`** is a new place in the world's tree, for institutions, each held by its own. At alpha the Prime Minister's
  office holds Jeruelism's.

## Collisions

- **The lounge's main room** gains a shelf. The terminal, the weapons rack, Dave's door and the restroom stairs are there
  already; the food build adds the floor and the table.
- **`read`** is used by every written thing: signs, screens, sheets, notebooks, ledgers, the tally board. None may change
  except books.
- **The city directory** (test content) is a printed book today and becomes a directory-shaped text.
- **The Constitution** is read from the Archive and by the law commands. The shelf copy is one more reader of the same text.
- **`crossing-ritual`** is a shipped behavior for a street crossing guard and has nothing to do with *The Crossing*.
- **Food-and-drink** adds four tropes and moves one. They are filed with the rest.

## The surface

### The command sheet

| command | does |
|---|---|
| `read <book>` | opens it at your place on a phone, or where it lies open on paper |
| `read <book> <place>` | opens it there: `read jeruel kings 14`, `read jeruel kings 14:3`, `read constitution II.4` |
| `read <book> page <n>` | opens it at that page (ships today) |
| `read <book> --next` · `--back` | turns the page, for people who play without the reading page |
| `read <book> --contents` | lists what is in it |
| `read <book> --find <words>` | phone only: every place those words appear |
| `read <book> --phone` | reads your phone's copy when a paper one is also in reach |
| `read <book> --in <language>` | the same place in a translation, if you read both |
| `books` | what is on your phone, and your place in each |
| `books find <words>` | searches every published text by title, author and subject |
| `books keep <title>` · `books drop <title>` | puts a text on your phone, or takes it off |
| `books quiet <title>` · `books quiet <title> --off` | keeps it, but stops (or restarts) its references in your chronicle |

### How a person gets the verbs

- **`read`**: everyone has it. With a paper copy in reach you read the paper; otherwise the copy on your phone.
- **`books`**: the **Books** app. Free, on every new character's phone, removable. Without a phone or implant to show it on,
  it answers as every app does today.
- **No command for tropes.** The owner: *"whats wrong with the CMS and the wiki and just browsing them?"* Authors browse the
  folders in the CMS, search them with `grep`, or have their own AI do either. Anyone may read the wiki's pages.

### The transcript

**A paper book.**
> `read jeruel`
> *The Book of Jeruel · The Judges, chapter 7 · page 381 of 1,180*
> *1 A man named Reuben promised an elf named Keturah that he would put a roof on her house before the rain…*

> `read jeruel kings 14` — the same, at *The Kings, chapter 14*.
> `read jeruel kings 40` — *The Kings has 22 chapters.*
> `read jeruel leviticus` — *There is no Leviticus in the Book of Jeruel.*
> `read jeruel page 2000` — *The Book of Jeruel has 1,180 pages.* (ships today, in this shape)
> `read jeruel --find coat` — *You'd have to turn the pages and look. The copy on your phone can search.*
> `read jeruel` in the dark — *There is writing on the Book of Jeruel, but you cannot make out a word of it in this light.*
> (ships today)
> `read jeruel --next` on the last page — *That is the last page.* `--back` on the first — *That is the first page.*
> a torn page — *Page 412 of 1,180 has been torn out; a stub of it is left at the spine.* (ships today)

**A described part.** Italic, no verse numbers. (The words are a draft; the owner approves every description.)
> *The Kings, chapter 1 · page 398 of 1,180*
> *The names of everyone who asked for a king, by household, with what each of them was asked to bring. Several brought
> something else, and that is written down too.*

**The missing part.**
> *The Wandering, chapter 6*
> *The account of the mage. This chapter was eaten.*

**The phone.**
> `read jeruel` with nothing kept and no copy in reach — *You don't have the Book of Jeruel. `books keep jeruel` puts it on
> your phone.*
> `read jeruel --find coat` — *"coat" is in 5 places in the Book of Jeruel:* then one line each: *The Kings 14:1 — …had a
> coat of wyvern hide.*
> `read jeruel --find zeppelin` — *"zeppelin" isn't in the Book of Jeruel.*

**The app.**
> `books` — *On your phone: the Book of Jeruel, at The Kings 14 · the Constitution of the Compact, not started.*
> `books` with none — *There are no books on your phone. `books find` looks for some.*
> `books find bees` — *The Book of Jeruel (scripture, 1,180 pages).* Nothing found — *Nothing published matches "bees".*
> `books keep jeruel` — *The Book of Jeruel is on your phone.* Again — *You already have the Book of Jeruel.*
> `books keep zeppelin` — *Nothing published is called "zeppelin".*
> `books keep directory`, where two match — *Which directory? The city directory, or the harbor directory.*
> `books drop jeruel` — *You take the Book of Jeruel off your phone.* Not there — *You don't have the Book of Jeruel.*
> `books quiet jeruel` — *Your chronicle won't point to the Book of Jeruel.* `--off` — *Your chronicle points to the Book of
> Jeruel again.*

**A language you do not know**, on paper or phone.
> *The Count of the Fourth Hall · page 1 of 6*
> *This is written in the hold tongue, which you can't read.*
> `read count --in trade` with a translation published — opens it at the same place. With none — *Nobody has put the Count
> of the Fourth Hall into the trade tongue.*

**The chronicle.** The line ships today; the reference is new.
> *Mara Voss gave their word to Dave, and broke it.* · **Judges 7**
> With two books that tell it: · **Jeruel, Judges 7** · **the Count, line 3**

**The shelf.**
> In the lounge's description: *A small bookshelf leans against the wall with two books on it.*
> `take jeruel` — *It belongs on the shelf. You can read it here.*
> `tear jeruel page 3` — *It belongs to the lounge, and somebody else will want that page.*

**Finding a trope**, with tools that ship. Each situation writes out both its acts and who is in it, so a search from either
side finds the file:
> `grep -r "stand by or desert" /morality` — lists *The Promise* among its matches, though it is filed under *keep or break*.

**A trope in the wiki.** Every situation has a page, and so does the kit as a whole. Prose and layout are the author's; the
facts are read live from the kit, so a page never goes stale.
> `wiki the promise`
> ***The Promise.** Somebody gives their word, someone else relies on it, and then it stops being convenient. People have told
> it as the Pied Piper, and as the two sons, one of whom says "I will" and does not go.*
> ▸ *Spoiler: how it can end*
> ▸ *Spoiler: what the game can see, and what it does about it*
> ▸ *Spoiler: where it is told* — *Judges 7, in the Book of Jeruel*
> ▸ *Spoiler: writing with it* — *what a place needs before this can happen there, an example, and where its file is*

With `settings set spoiler.appetite 1` they are simply open.

### What others see

- **Reading paper:** nobody is told, as today. **The shelf copy lies open** where it was last turned to, and looking at it
  says where.
- **Two people reading one copy:** each keeps the page they opened. Turning yours never turns theirs.
- **Reading a phone, keeping, dropping, quieting:** nobody sees anything, and nobody can ask.
- **Somebody else's chronicle** shows *your* books' references. Yours are never shown to anyone.

### Names

Jeruelism · Jeruelites · the Book of Jeruel (answers to `jeruel` and `scripture`) · its books: The Crossing, The Wandering,
The Judges, The Kings, The Prophets, The Signing, The Names, and the Psalms · the app: Books · parts of a text: *written,
described, missing* · the acts, as the trope-book slate lists them (provisional).

### Defaults and settings

- A new phone has the Books app and no books.
- A kept book's references are on until you quiet it.
- A text is in the trade tongue unless it says otherwise, and complete unless it says otherwise.
- Dropping a book forgets your place. Uninstalling the app forgets all of it. Losing the phone forgets nothing.

### Costs and who may

- Everything is free. Reading takes no game time beyond opening the book.
- **Anyone who can publish content somewhere can publish a text there.** It can be found once that place is open to the
  public, and never before.
- **Changing a trope** takes the pen over it. The Prime Minister's office holds it all, and can hand an act or a single
  situation to somebody else and take it back. No player has one by default.

### What happens on its own

- **A phone copy changes when its author changes the text.** Your place stays with the chapter, even when page numbers move.
- **A paper copy never changes.**
- **A reference appears in your chronicle** as soon as you keep a book that tells that story, for old lines too, and goes
  when you drop or quiet it. Nothing announces it.
- **A paid trope that is edited stops paying** until the law adopts the new version (ships today).

### The tropes it plays

None. Reading, keeping and searching are morally neutral, and nothing is recorded for them. *The Slight* gains a chronicle
line so that Prophets 2 has something to point from: *"{speaker} was unkind to {listener}."*

### The law's notes

The Standing Act names seven tropes by version, and none of the seven changes in a way that alters its pay. No law says who
holds the tropes or that a faith keeps its own book; both are recorded for the legislature in executive-slate Part 10.

### Who carries it

- **Books on a phone:** any person with a line, player or character. The world's people are given none: nothing reads them.
- **Faith is not a state of anyone.** No person has one on record.

### The author's surface

- **A text**: its title, author, language, whether it is complete, how its parts are named (book, chapter, verse; chapter;
  entry; page; none), and its parts in order, each written, described or missing. ⭐ A part's number never changes.
- **A described part** says how many pages it takes, and may cover a run of chapters.
- **A translation** names the text it translates.
- **A copy on paper** names its text.
- **A chapter may name the trope it tells**, or none.
- **A trope's situation**: name, what happens, the two acts, who is involved, where it was heard before, the choice, and its
  endings. An ending the game can see names the shipped trope that sees it.
- Each ending may carry the alignment mark (*owes* · *leans to the rule* · *leans to the person*). Nothing reads it yet.

### The examples it ships

| book | where | shows |
|---|---|---|
| the Book of Jeruel | the lounge, and every phone that wants it | huge, open, mostly described, one part missing |
| the Constitution | the lounge, and phones | short and complete, in articles; one text with several readers |
| a pamphlet | testbed | a page or two, no contents |
| a novel | testbed | complete, long, chapters only |
| the city directory | testbed | entries A to Z |
| a notebook | testbed | your own hand, in the same interface |
| a damaged manuscript | testbed | missing parts, and torn pages |
| *The Count of the Fourth Hall* and its translation | testbed | a language, and matching numbers |

Tropes: every shipped one is filed under a situation. The sixteen situations already written are joined by the three the
chapters need: *Because She Said So*, *You're Better at It* and *I Told You So*. Rows that fail the trope test stay where
the engine needs them and are marked as manners, so an author reading them knows they are not stories.

### Launch content it changes

| what | who asked |
|---|---|
| **the lounge's main room**: one small bookshelf with two books, and a line of description | the owner, 2026-12-28 (lounge-slate § *Kinds of room*) |
| a new character's phone: the Books app | the owner, 2026-12-28 |
| the player guide *Who you become*: its line that every reading can be read links to the pages, which makes it true | the owner, 2026-12-28: own the record, meter it by spoilers |

Nothing on Market Street, in Dave's Bar or in Saxonberg.

### The screen

One reading page, for paper and phone:

```
┌──────────────────────────────────────┐
│ The Book of Jeruel     ☰ Contents  ⌕ │   ⌕ on a phone only
│ The Kings · chapter 14               │
│                                      │
│  1 There was a catfolk named Naaman  │
│    who had a coat of wyvern hide…    │
│                                      │
│ ‹ back      page 412 of 1,180  next ›│
│ printed 3 Ingot                      │   "always current" on a phone
└──────────────────────────────────────┘
```

- **Contents** lists every part. Described ones are dimmer; missing ones say so. Choosing one opens it.
- **A described part looks different**: italic, no verse numbers. **Handwriting** shows whose hand it is. **A torn page**
  shows the stub.
- **A long chapter** is several pages. Turning past its end goes to the next part, and a described run is one turn.
- **The phone's page is yours**; the paper's footer says when it was printed.
- **It assumes no phone**: the same page must work later on a tablet or a wall.
- ⭐ It is judged by eye before review, at a wide window, a laptop and a phone, with a long chapter, a described run, a
  notebook and a page you cannot read.

## Surface decisions

- **Invisible in play, documented in the wiki.** The owner: *"tropes should more or less be invisible to the player, they're a
  tool for content authors"*; and *"our philosophy is to own the record and then meter the access through our spoiler system.
  if someone wants the spoiler they can enable it and get whatever they want without having to dig through source code."* So
  nothing in play announces a trope, and the wiki holds all of them.
- **Every spoiler is the kind a player can open.** What happens in the story is open; its endings, what the game detects and
  records, what it pays, and the chapters that tell it are one click. Nothing about tropes or scripture is put at a level an
  ordinary player cannot reach: that would be prohibition.
- **Scripture gets wiki pages too**: the faith, each of its books, who recurs, and where each story was heard before. Sources
  and connections between chapters are spoilers. The bucket on Tirzah's head is one of them: neither the text nor help
  explains it, and the wiki does for whoever opens it.
- **One interface.** The owner: *"the players should only really have to learn one thing."*
- **Paper has no search.** Turning to a chapter is instant, from the contents; finding a word means reading.
- **Everything unwritten in Jeruel is described**, with one part missing. The descriptions settle nothing important, so a
  chapter can be written later.
- **References come only from books you keep.** Otherwise one faith becomes the game's official word on what a life meant.
- **God** is believed in, never explained, and never confirmed by the game (Kings 4).
- **The approved chapters ship word for word.** The bucket on Tirzah's head is never explained, in the text or in help.
- **`The Names`** is listed last in the contents, with one line in place of its text: *This book is not finished.*
- **A chapter may tell no trope.** Crossing 1 and 2, Judges 2, Kings 2 and 4, Signing 7 and the psalm name none.

## Lens pass

1. **Pedagogy** — Dominant skill: reading closely. It asks what a text is, what a copy is, why numbering matters, and why
   translations line up. The sums in the chapters can be checked. ⚠ Gap: no Discipline names reading, and none is added.
2. **Expression** — The ordinary book is content alone, at any length. *Described* lets one author imply a thousand pages.
   Grain: the shapes of contents; invariant: a part's number never moves.
3. **Immersion** — Paper keeps its age, its tears and its open page. A phone reference on a diegetic chronicle is the thinnest
   spot. **Participation** — anyone may start a faith by writing one; the world can end up with books we would not write.
4. **Values** — The game says what happened; a book says what it meant; the reader picks the books. Nobody is measured.
   Tropes played: none.
5. **Continuity** — `read` answers the same on a tablet of clay, a printed Bible and a phone. Only the limits change.
6. **Economy** — Produces and consumes nothing at launch. ⚠ Gap: no demand for paper copies until printing sells them.
7. **Governance** — The pen over tropes reads people's deeds, so it is named: the Prime Minister's office, delegable, checked
   by the version pin, the courts and elections.

## The drive

### Blocking drive

| # | what a person does, and what they see | pace | how |
|---|---|---|---|
| 1 | A new player wakes in the lounge and looks. The shelf is there, with two books | instant | player |
| 2 | Reads Jeruel from the shelf, opens the contents, goes to Crossing 2, turns to the next page | instant | player |
| 3 | Reads on past Wandering 5: the eaten chapter, then a described run as one turn | instant | player |
| 4 | Tries to take it, tear it and search it. Refused each time, in the lines above | instant | player |
| 5 | A second player reads the same copy at another chapter. Neither page moves the other's | instant | player |
| 6 | Runs `books` with none, finds Jeruel, keeps it, walks out of reach of the shelf and reads it | instant | player |
| 7 | Searches it for *coat*, opens a result at its verse, leaves, returns to the same place | instant | player |
| 8 | Runs every command on the sheet once by typing alone, with no reading page open | instant | player |
| 9 | Reads the Constitution at an article, on paper and phone | instant | player |
| 10 | In the testbed, opens the pamphlet, the novel, the directory and the manuscript. Contents suit each | instant | player |
| 11 | Writes in the notebook and reads it back in the same interface, in their own hand | instant | player |
| 12 | Tears a page from a testbed book. The stub shows; the phone copy is whole | instant | player |
| 13 | Reads a paper book in a dark testbed room, and cannot. The phone still reads | instant | player |
| 14 | Opens the *Count*, on paper and on a phone, not knowing the hold tongue. Closed in both | instant | player |
| 15 | Opens it knowing the hold tongue, and switches to the translation at the same line | staged | staged |
| 16 | Gives their word on a job in the testbed and breaks it. The chronicle line has no reference | staged | player |
| 17 | Keeps Jeruel. The old line now reads *Judges 7*, and clicking it opens the chapter | instant | player |
| 18 | Quiets it, and the reference goes. Turns it back on | instant | player |
| 19 | A second player who keeps nothing reads that chronicle: no reference | instant | player |
| 20 | An author replaces a described chapter with words. The phone shows them at once and the reader keeps their place; the shelf copy still describes it | staged | staged |
| 21 | An author publishes a second small faith in the testbed that tells *The Promise*. The line carries both references | staged | staged |
| 22 | An author browses the kit in the CMS, then finds *The Promise* with `grep` from each of its two acts, and a situation the game cannot see | instant | player |
| 23 | A player opens *The Promise* in the wiki with spoilers off, sees them folded, opens one, then turns spoilers on and sees them open. On the public web they are left out | instant | player |
| 24 | That player follows *writing with it*, and in a place they hold publishes a short text that tells *The Promise*. They keep it, and their own chronicle line now cites it | staged | player |
| 25 | The Prime Minister hands one act to somebody, who edits a situation in it and is refused in another act. The Prime Minister takes it back | staged | player |
| 26 | The world restarts. The shelf, its open page, the kept books, places, quieted book and torn page are as they were | staged | player |

### Soak drive

`religion.soak`: over a game month, a reader keeps a text through several edits and never loses their place; paid tropes go
on paying under the filed kit; the shelf survives the main room changing many times.

## Acceptance criteria

- Somebody who has never seen the game can go from the shelf to Kings 14 without being told how.
- The same person needs nothing new to read it on a phone.
- Every approved chapter and the psalm read exactly as approved.
- Nothing in play tells a player what a trope is called, except the published pay list.
- A player who wants to know everything about a trope can, from the wiki alone, without opening a file or the source. One who
  does not is never shown more than what the story is about.
- Somebody who has only ever played can start at a line in their own chronicle and end up having written a telling of that trope.
- Nothing shows, counts or hints at who keeps which book.
- A second faith, and a book of every shape, are published with no code.
- Every sign, screen, sheet and ledger reads as it did before.

## Cross-references

- [narrative.md](../subsystems/narrative.md) · [paper.md](../subsystems/paper.md) · [language.md](../subsystems/language.md) ·
  [exchange.md](../subsystems/exchange.md) · [chronicle.md](../subsystems/chronicle.md) · [standing-ledger.md](../subsystems/standing-ledger.md)
- In flight: food-and-drink (the lounge, cultures, four tropes) · sweep-2 (the document store, the chronicle)
