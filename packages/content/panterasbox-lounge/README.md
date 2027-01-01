# panterasbox-lounge

The lounge — Dave's Bar and its warren — as ONE content pack (content
packs wave 4b). Root `/world/lounge`; the `lounge` group holds title over
`/world/lounge` and `/stuff/idea/lounge`.

| where | what |
|---|---|
| `content.yaml` | the `/world/lounge` FolderZone |
| `content/place/` | `lounge` and `side-room` (the kinds of room the warren opens, below), `bar`, `office`, `restroom`, `kitchen` (east of the bar, where Stew bakes), `offstage` — ⚠ the `wire-alcove` was deleted: a doorless room nothing linked to, which existed so the E2E suite had a spawn point. Its wardrobe (the sandbox door) moved to the bar. |
| `content/thing/` | `terminal` (the TPA node — the pack's boot entry), `bar-menu`, `back-bar`, `bar-counter`, the four bottles, `cocktail-glass`, `mixing-glass`, `shaker`, `tip-jar`, the two neons, `bandage` |
| `content/idea/` | `warren`, `business` |
| `content/agent/` | the cast: `ambrose`, `bev`, `dave`, `jory`, `tolla`, `wren` |
| `elsewhere/stuff/content/idea/lounge.yaml` | the library root |
| `content/idea/warren.yaml` | what the lounge is made of: its kinds of room, and what stands in the main one |
| `content/place/{lounge,side-room}.yaml` | the kinds of room, on `kind/lounge-room`, which gives each its light, its cushioned floor and its brass table: the one with the bookshelf, and the plain one |
| `content/thing/bookshelf/main-room.yaml` | the bookshelf. It keeps its books, open where they lay |
| `documents/texts/constitution.text.yaml` | the Constitution as a book to read: it presents the law, and copies none of it |
| `elsewhere/religion/`, `elsewhere/wiki/documents/main/` | Jeruelism (below) |
| `documents/msh/` | `martini`, `daiquiri`, `last-call` — the `msh` document kind, run with `run /world/lounge/msh/<name>` |
| `documents/settings/lounge.settings.yaml` | `defaultStartLocation: /world/lounge/idea/warren` |

Rows are sorted by their class's Stuff branch (`location`/`thing`/`idea`/
`agent`); the source mirrors it under `packages/server/src/mud/world/lounge/`.
The bar's stations, the cocktail recipes and the tip-jar template are the
hospitality trade's (`/trade/hospitality`); the bar `props:` them by
reference. The bottles are the venue's own stock.

## Jeruelism, carried here for now

The first faith, the people who keep the Book of Jeruel. It ships here until there is a realm for it, the way a motel has a
Bible in the drawer. It is not the lounge's: everything is at `/religion/jeruelism`, a title of its own, and moves whole.

| where | what |
|---|---|
| `elsewhere/religion/content/jeruelism.yaml` | the Jeruelites, who keep the book, and their one seat, the scribe |
| `elsewhere/religion/documents/jeruelism/texts/jeruel.text.yaml` | the book's head: every book and chapter in order, and which are written, described or missing |
| `elsewhere/religion/documents/jeruelism/texts/jeruel/<book>/<chapter>.text.yaml` | the words of a written chapter, one verse to a line |
| `elsewhere/religion/content/jeruelism/thing/jeruel.yaml` | the paper copy on the bookshelf |
| `elsewhere/wiki/documents/main/` | ten pages about it |

**To write a chapter** that is only described: put its verses in
`texts/jeruel/<book>/<chapter>.text.yaml` and take its `described:` out of the head. A
run (*chapters 17 to 18*) is split in two first. Phones have it at once; a copy
already printed keeps the description it was printed with. ⭐ A number, once here,
never moves, for people quote them: `lint:texts` compares with what was shipped
last. A verse withdrawn stays as `~`.

**What a chapter tells.** `tells:` names a trope from the kit by the
word it is filed under, on the chapter and in the head's own list. It is how a
line of somebody's chronicle finds the chapter. ⛔ This pack does not need the kit:
where nobody ships one the words name nothing, and the book reads the same.

**The verses are held to what was approved.** `__tests__/jeruel.test.ts` compares
each written chapter with
[scripture-slate](../../../docs/slates/society/scripture-slate.md), and with a
digest that stands when the slate has been put away.

The pen is the Jeruelites', the organization at `/religion/jeruelism`. Its
committee writes, and hands the book on with `house appoint <who> to scribe at
/religion/jeruelism`. The committee is the group `/religion/jeruelism/groups/committee`,
empty as shipped; the lounge team holds its roll and adds its first member
(`group add`), and then the committee is given its own (`pack.yaml`).
