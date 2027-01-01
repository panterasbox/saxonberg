# Texts — books, on paper and on a phone

The source of truth for what a text is, how it is laid into pages, what a copy of one keeps, the reading page, the Books
app, and how a text points at the stories it tells. Read it before editing `lib/document/Text.ts`, `TextCatalogue`, `Book`,
`Bookshelf`, `BooksApp`, `ReadController` or `TextPageBody.tsx`.

What paper adds to words (a thing, frozen, marked, carried) is [paper.md](./paper.md). What a trope and an ending are is
[narrative.md](./narrative.md). The page about a trope is [wiki.md](./wiki.md).

## ⭐⭐ A text, a copy, a faith

- **A text** is the words, however long, and how they are divided: a pamphlet, a novel, a directory, a constitution,
  scripture. It is a document (kind `text`), so anybody who may write somewhere may publish one there, with no code.
- **A copy** is that text in some form. **Paper** is an edition: frozen the day it was printed. **A phone's** is the text as
  it stands now. Both answer the same places, in the same grammar, on the same page.
- **A faith** is rows, at `/religion/<name>` (a root for who owns a thing, beside `/corpo` and `/guild`), and no code: a book, the wiki pages about it, a paper copy. Jeruelism's ship in
  the lounge's pack until there is a realm for them, and are the faith's own all the same (a title claim of its own; the paths
  say nothing of who carries them). *The Book of the Bridge*, in the testbed, is the second.

## Where the code lives

| concern | home |
|---|---|
| what a text is; its layout into pages; the place grammar | `lib/document/Text.ts` — `Text` · `PartWords` · `TextLayout` · `TextStanding` |
| the kind | `packages/content/platform/documents/kinds/paper/text.kind.yaml` |
| every read of one | `platform/idea/catalogue/TextCatalogue.ts` |
| the protocol a copy answers | `lib/description/Readable.ts` — `readFor(viewer, ask?)`, `ReadAsk`, `Reading` |
| paper | `platform/thing/Book.ts` · `Sheet.ts` · `Bookshelf.ts` |
| the phone | `platform/idea/BooksApp.ts`, row `/platform/idea/app/books` |
| the verbs | `cmd/perception/read.yaml` · `cmd/device/books.yaml`; `ReadController`, one `books` controller to a subcommand |
| what is said | `reasons/books/**` |
| the reading page | card `book`; `TextPageFrame` in `@saxonberg/types`; `TextPageBody.tsx` |
| the gate | `lint:texts` (`scripts/check-texts.ts`) |

## The text

### A head, and a document to a part when it is large

A text's **head** has a `title` and names every part in order. Each part is in one of three states:

| state | in the head | its page |
|---|---|---|
| **written** | `lines:` inline, or nothing — then its words are the document at `<head>/<the part's ids>` (`jeruel/the-kings/14`), which holds `lines:` and nothing else | numbered lines, or prose when the text names no line division |
| **described** | `described: { pages, text, through? }` | italic, one turn however many pages it takes; `through` covers a run (*chapters 8 to 10*) |
| **missing** | `missing: { note }` | the note; a turn that takes no page |

So a pamphlet is one file and a Bible is a tree of them, and what is in a book, what state each part is in and how many
pages the unwritten ones take are one small read. ⚠ `lint:folders` holds a folder of parts to twenty-five.

The rest of a head: `short` (the name a citation uses: *Jeruel*), `genre` (what a search calls it: *scripture*; *book* when
unsaid), `author` (a caption, never who wrote the document), `language` (a language row's path; none is the common tongue),
`complete`, `divisions` (`[book, chapter, verse]`, the last being its lines'), `keywords`, `subjects`, `tells`, `translates`,
`presents`.

### ⭐⭐ A number never moves

A part is named by its authored `id` and a line by its position. A line withdrawn stays as `~`; a chapter not yet written is
`described` under the number that waits for it. People quote *Judges 7:3*, and a citation is a promise. `lint:texts` compares
every shipped text with `origin/master` and refuses an id gone or a line lost.

### Words set apart

`*so*` in a line is italic on the page and in the transcript. The marks are read off when the text is: `TextLine.text` is
the plain words, which a search, an excerpt, a sheet and an edition's plain pages use, and `TextLine.runs` is the same words
in runs, there only when some of them lean. `\*` is an asterisk. A line break in a line is the author's, and every page keeps
it: that is how verse is set.

### What one may claim

Whoever may write a text decides everything about it, and the game reads it for everybody who looks, so a head that claims too
much is refused at the save, by name (`MOST` in `Text.ts`; `lint:texts` reads through the same parse): 5,000 parts, each number of a
described run counted · 50,000 pages described · 50,000 lines and 8,000,000 characters to a document · 20,000 characters to a
line · 200 to a title or a keyword · 50 keywords · 8 divisions deep · 1,000 tellings · numbers of six figures. A Bible whole in one document
is well inside it. ⚠ No pattern with an unanchored start may run over an author's line, and what is typed for a place is 300
characters at most.

A `language:` must be a language, and what a head `presents:` must be there and read through its mapping, or the save and the
install refuse it (`checkPointers`).

### `presents:` — a book of somebody else's words

A head may carry, in place of parts, `presents: { path, parts, id, title, lines, lineId, lineText }`: where another document's
parts and lines are. The Constitution on the lounge's shelf is one, over `/compact/law/constitution`. Nothing is copied, a
provision is cited by its own id (`read constitution II.3`), and an amendment is on the page at the next read. ⭐ Being a book
is an act of publishing ONE document, so the mapping is on the head and never on the law kind: a hundred laws of nature do not
answer `books find`. The reader must be able to read both.

### Pages

`Text.layoutOver(words)` fills pages of 1,800 characters and never splits a line; each part starts a page. `TextLayout` is the
result: its turns in order, each with its part, its page and its span. **A turn is not a page**: a described run is one turn
of many pages and a missing part is a turn of none, so a place kept anywhere is a turn or a bookmark, never a page number
alone.

`TextLayout.placeNamed(words)` is the one place grammar, asked by paper and phone: `page 412` · `kings 14` · `the kings 14:3` ·
`kings chapter 14` · `II.4` · a part's title or keyword · an entry's name. It answers a place, or `not-in-text` ·
`part-past-end` · `no-such-page`. No command knows a chapter from a verse.

## ⭐⭐ Reading one: `TextCatalogue`

Reach it as `StuffApi.singletonSync('/platform/idea/catalogue/TextCatalogue', () => new TextCatalogue())`; nothing stands it
at boot.

| door | answers |
|---|---|
| `open(path)` · `layoutOf(path)` | the text, or its pages, for whoever is acting; refuses `document-read-denied` |
| `publishedText(path)` · `publishedLayout(path)` | the same while ANYBODY may find it, else null |
| `named(words)` · `among(words, texts)` | the published text some words name, one · tie · none |
| `search(words)` | what `books find` lists |
| `telling(trope)` | where the published texts tell a trope, by its word: the first twenty places, each cited, with the line that opens it, and how many more |
| `cited(text, at, line, closed)` | how a place is cited and typed; by its page where the language is closed |
| `inLanguage(path, language)` · `translationsOf(path)` | the same text in another language |

- ⭐⭐ **It is the one catalogued kind that is private until its path is opened** (`catalogued … readers: path`,
  [document-store.md](./document-store.md)). What it remembers is remembered for the game and answered per reader: `open` and
  `layoutOf` ask the path's readers on every call, before the memory answers, and the memory the family shares
  (`peek`, `resident`) holds no text at all. A chapter with readers of its own is a blank page to whoever may not read it.
- ⭐⭐ **One text that cannot be read breaks nothing for the rest.** Its language may go, or what it presents be closed, after it
  was saved. Every read of more than one passes it over as it does one nobody published (`sound`), and its keeper is told once,
  in `errors`; asked for by name, it *isn't published any more*.
- ⭐⭐ **A text in a home or a studio takes no name from one that is not.** Anybody may publish a *Book of Jeruel*. Where words name
  several equally, those outside homes and studios are meant (`among`); two of the same standing tie. The same order holds for
  the places a trope is told in, and for translations. One that nothing typed would open is not listed.
- **Published** means the land is published AND the readers are everyone. A writer finds their own draft by its path.
- **Cost:** a head is one read; its pages are one read to each part document, once, then nothing until somebody writes one. A
  text that presents another is re-read at every open, because nothing tells this catalogue that a law was written.
- A search asks the store for the longest word typed and looks for the others on the cards that come back.

## Paper

A row names its text: `text: /religion/jeruelism/texts/jeruel` on a `Book` is a copy of it **as it stands when the book is
made** (`seedText`, `DocumentApi.printText`). ⛔ What is printed is what everybody who may read the text may read, whoever's coming
in made the copy: a chapter kept back is a blank page, and a private text is printed only for a row its own holder keeps, since
whoever holds a book reads it. `edition:` names one already frozen, for a thing with no text behind it (a forme's
sheet). An edition of a text keeps the plain page to each turn, the turns, the head's map and the language, so a paper copy
answers every place as the text did that day. [paper.md](./paper.md) has the edition's rules.

`Book` is one edition and the leaves that differ:

- `leaves` holds a record only for a page somebody wrote on or tore out. A thousand-page book with one page gone keeps one.
- `openAt` is where the copy lies open: where anybody last turned to. A look says so (*It lies open at The Judges 7.*).
  `_openFor`, in memory, is each reader's own page in this copy, so nobody's turning moves anybody else's; a restart forgets
  it and they find the book where it lies.
- A page torn out is a stub, on the page and on a look. ⭐ **A book kept by a container its reader does not own loses no pages
  to them** (`kept-copy`): the question is what the book stands IN, a shelf or a chest, never the room.
- Paper is not searched (`paper-has-no-search`).
- A notebook is the same class with no edition: pages, and hands.

**`Bookshelf`** is a holder that keeps its stock: the house's books leave with nobody (`belongs-on-shelf`), and a thing with a
person's own name on it does. Its books are its `props:`, and are kept as their readers left them. The shelf is a prop of its
room; the lounge's belongs to one kind of lounge room ([location.md](./location.md) § *What stands in the main room*).

⚠ Print wants a bright light (60 lux). The testbed's library has one.

## The phone: `BooksApp`

On every new character's line, free, removable. `books` · `books find` · `keep` · `drop` · `quiet [--off]`. A kept text is its
path, what it was called, the place in it and whether it is quiet: never a word of it. So a phone copy changes when its author
changes it, and a text taken back is a name and nothing more.

- ⛔⛔ **Nobody can learn what a person keeps.** Every door answers the person whose line it is on while they are the one
  acting, through `books`, `read` or `chronicle`, and nobody else: not an `eval`, and not a thing whose code runs while they act. The
  helpers of those verbs that lead to the app answer the verb alone. No door can be shadowed or overridden. ⚠ That is against code that plays by the surface; `eval`'s own sandbox is not a wall
  ([shell-author.md](./shell-author.md)). The list is in a hard-private map behind a gated getter that only the person's
  record passes, because a field of a Stuff is read by whoever holds it. Nothing counts, marks or tells it.
- **The place** is a bookmark: a part, and how many pages into it. When earlier chapters grow or shrink the page number
  moves and the reader does not; a chapter that shrank clamps.
- ⭐ `read` looks in reach first, then on the phone; `--phone` skips what is in reach. The app hands `read` an object that
  answers `readFor` as a book does, so the command knows no phone from a shelf.
- `--in <language>` opens the same place in a translation, always on the phone: no paper holds a tongue it was not printed in.
  `--next --in` turns the translation's own pages.

## ⭐ A language you do not read

One question, `LanguageCatalogue.closedTo(reader, language)`, asked by a book, a sheet, a screen and the app. Closed, the
title, the page and the count answer; the words are never put in the page, so they are in no line, no frame, no card and no
`recall`. **A part's title is a word of the text**, so a closed text's heading, contents, citations and chronicle references
are page numbers. See [language.md](./language.md).

## The reading page

The `book` card (one, two columns wide, to the connection that asked) beside the transcript's own lines. `TextPageFrame` is
one page as one reader reads it: title, heading, body by state, the footer (*printed 3 Ingot* · *always current*) and **every
button's command whole**. The client composes none. Contents and a search are bodies of the same page. ⛔ Where the page stands
in the text (`stands`) is never in the frame: a part's id can be a word the reader may not read. Paper and phone are the same
page, and nothing in it knows which it is, so a tablet or a wall can show it. See [card-surface.md](./card-surface.md).

## ⭐ What a text tells

A part, or a line (`{ text, tells }`), may name the **trope** it is a telling of, by the trope's word; the head's
`tells:` lists exactly those, and is the card key both readers below use. A word nothing answers to is no reference and nothing
else, so a book reads the same in a world with no roster installed. ⛔ Nothing in play names a trope: what a reader is shown is
a place in a book.

- **Your chronicle.** `BooksApp.referencesTo(endingKeys)` answers where the reader's own, un-quieted books tell the trope a
  deed closed an ending of: *· Judges 7*, or *· Jeruel, Judges 7 · the Ferry, line 3* when more than one book tells it.
  The READER's app is asked, whoever's chronicle it is; nothing is stored on a line. See [chronicle.md](./chronicle.md).
- **The wiki.** `TextCatalogue.telling(word)` lists the published ones on the trope's page, behind a fold.

## Publishing one

A pack ships a text as `<name>.text.yaml`, in any folder of its `documents/`:
`elsewhere/religion/documents/jeruelism/texts/jeruel.text.yaml` is `/religion/jeruelism/texts/jeruel`.

A person makes one in any folder they may write: *New document* in the CMS with the kind **Text**, or an agent's `write` with
`kind: text`. `text` is the one kind whose declaration says `authored: true`. It is a draft of your own until its folder's readers are everyone
(`title readers <folder> public`), then anybody's to find. A head that does not read is refused by name.

The testbed ships one of every shape under `/world/terminus/texts/`: a pamphlet, a novel, a directory, a manuscript with
missing parts, *The Count of the Fourth Hall* and its translation, and a faith.

## Pitfalls

- ⚠ Don't keep a page number as a place. Keep a turn (paper, whose turns never move) or a bookmark (`bookmarkAt` / `resume`).
- ⚠ An edition's plain `pages` hold the words whatever the language. A new reader of them asks `closedTo` first.
- ⚠ An edition's path is a hash of its plain pages: a text reprinted with only its emphasis changed binds the first printing.
- ⚠ A text's editions are filed under it. Read a part by its exact path, never by listing the folder.
- ⛔ Don't give an app, a card or a log a count of readers, or a list of who keeps a book.
- ⛔ Don't add a field that says what faith somebody is. Faith is not a state of anyone.

## Deferred seams

| deferred | attach point | with |
|---|---|---|
| margin notes; selling, printing and binding books | a leaf's `passages` on a printed page; `seedText` | [printing-slate](../slates/trades/printing-slate.md) |
| a tablet, a wall | `TextPageFrame` names no phone; a `DisplaySource` arm | [screens-and-channels-slate](../slates/client/screens-and-channels-slate.md) |
| a text too large for one edition; a division with more than 25 written parts | an edition per top division; grouping folders in the part path | [scripture-slate](../slates/society/scripture-slate.md) |
| the `presents` mapping as a trait of a kind | the third head presenting one kind | here |
| a shade's kept books | a fork slice of `BooksApp`'s own | [exchange.md](./exchange.md) |
| handing on one act or one trope alone | `ParcelApi.subdivide` by path | [executive-slate](../slates/society/executive-slate.md) Part 10 |

## History

Built by the religion build (`build/religion`, 2026-12): the kind, the layout and the catalogue (W1), paper (W2), the app (W3),
the reading page (W4), references (W6), the Book of Jeruel (W8), the lounge's shelf (W9), the wiki (W7).
