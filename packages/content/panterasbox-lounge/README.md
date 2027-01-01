# panterasbox-lounge

The lounge — Dave's Bar and its warren — as ONE content pack (content
packs wave 4b). Root `/world/lounge`; the `lounge` group holds title over
`/world/lounge`.

| where | what |
|---|---|
| `content.yaml` | the `/world/lounge` FolderZone |
| `content/place/` | `lounge` and `side-room` (the kinds of room the warren opens, below), `bar`, `office`, `restroom`, `kitchen` (east of the bar, where Stew bakes), `offstage` — ⚠ the `wire-alcove` was deleted: a doorless room nothing linked to, which existed so the E2E suite had a spawn point. Its wardrobe (the sandbox door) moved to the bar. |
| `content/thing/` | `terminal` (the TPA node — the pack's boot entry), `bar-menu`, `back-bar`, `bar-counter`, the four bottles, `cocktail-glass`, `mixing-glass`, `shaker`, `tip-jar`, the two neons, `bandage` |
| `content/idea/` | `warren`, `business` |
| `content/agent/` | the cast: `ambrose`, `bev`, `dave`, `jory`, `tolla`, `wren` |
| `content/idea/warren.yaml` | what the lounge is made of: its kinds of room, and what stands in the main one |
| `content/place/{lounge,side-room}.yaml` | the kinds of room, on `kind/lounge-room`, which gives each its light, its cushioned floor and its brass table: the one with the bookshelf, and the plain one |
| `content/thing/bookshelf/main-room.yaml` | the bookshelf. It keeps its books, open where they lay. The Book of Jeruel on it is the `jeruelism` pack's, which depends on this one: install both |
| `documents/texts/constitution.text.yaml` | the Constitution as a book to read: it presents the law, and copies none of it |
| `documents/msh/` | `martini`, `daiquiri`, `last-call` — the `msh` document kind, run with `run /world/lounge/msh/<name>` |
| `documents/settings/lounge.settings.yaml` | `defaultStartLocation: /world/lounge/idea/warren` |

Rows are sorted by their class's Stuff branch (`location`/`thing`/`idea`/
`agent`); the source mirrors it under `packages/server/src/mud/world/lounge/`.
The bar's stations, the cocktail recipes and the tip-jar template are the
hospitality trade's (`/trade/hospitality`); the bar `props:` them by
reference. The bottles are the venue's own stock.
