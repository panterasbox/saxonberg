# panterasbox-lounge

The lounge — Dave's Bar and its warren — as ONE content pack (content
packs wave 4b). Root `/world/lounge`; the `lounge` group holds title over
`/world/lounge` and `/stuff/idea/lounge`.

| where | what |
|---|---|
| `content/world/lounge.yaml` | the `/world/lounge` FolderZone |
| `content/world/lounge/place/` | `lounge` (the Room every warren instance clones, with its cushioned floor and brass table), `bar`, `office`, `restroom`, `kitchen` (east of the bar, where Stew bakes), `offstage` — ⚠ the `wire-alcove` was deleted: a doorless room nothing linked to, which existed so the E2E suite had a spawn point. Its wardrobe (the sandbox door) moved to the bar. |
| `content/world/lounge/thing/` | `terminal` (the TPA node — the pack's boot entry), `bar-menu`, `back-bar`, `bar-counter`, the four bottles, `cocktail-glass`, `mixing-glass`, `shaker`, `tip-jar`, the two neons, `bandage` |
| `content/world/lounge/idea/` | `warren`, `business` |
| `content/world/lounge/agent/` | the cast: `ambrose`, `bev`, `dave`, `jory`, `tolla`, `wren` |
| `content/stuff/idea/lounge.yaml` | the library root |
| `content/msh/` | `martini`, `daiquiri`, `last-call` — the `msh` document kind, run with `run /world/lounge/msh/<name>` |
| `content/settings/lounge.yaml` | `defaultStartLocation: /world/lounge/idea/warren` |

Rows are sorted by their class's Stuff branch (`location`/`thing`/`idea`/
`agent`); the source mirrors it under `packages/server/src/mud/world/lounge/`.
The bar's stations, the cocktail recipes and the tip-jar template are the
hospitality trade's (`/trade/hospitality`); the bar `props:` them by
reference. The bottles are the venue's own stock.
