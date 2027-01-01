# arcana

Magic's substrate pack, and the first **capability pack** — a pack that
ships classes (`source/`) alongside its content (`content/` and `documents/`). Package
`@saxonberg/content-arcana`; namespace root `/arcana` (the tenth title
root, held by the PM-owned `arcana` group).

The classes are the building blocks effects are made from; the twelve spells
and the items made from them are rows (`content/idea/magic/`, `content/thing/magic/`).

## `source/` — the classes (`/arcana/<branch>/…`)

| class | backs |
|---|---|
| `thing/Wand` | the charged item: a battery + a bound working, fired with `zap` |
| `thing/Scroll` | the consumable: one reading, spent |
| `thing/Spellbook` | the teaching book — `study` |
| `thing/Conduit` | the transfer item between shells |
| `thing/Ring`, `thing/Amulet` | the **worn** charged hosts: `alwaysOn` sustains the bound working on the wearer |
| `thing/Potion` | a preset `Receptacle` — glass, 0.25 L, the potion keywords — so a catalog potion is three lines |
| `idea/material/PotionMaterial` | the potion LIQUID: `Potable` + `Arcane` + `Identifiable` over `ConsumableMaterial` |
| `thing/GlowlightMote`, `thing/SparkLocus`, `thing/WorkedFlame` | what the glowlight, spark and flame spells hold up in the room; the executor clones whatever a spell's `locus:` names, so a new one needs no kernel edit |
| `idea/cmd/magic/{Cast,Spells,Study,Zap,Recharge}Controller` | the five casting verbs' controllers |

Source mirrors path: `source/thing/Wand.ts` backs `/system/arcana/thing/Wand`. The
pack imports the kernel **only by package specifier**
(`@saxonberg/server/mud/lib/…`) through the server's `exports` map —
never by a relative path into the monorepo — so it is repo-portable.
Pack code writes **absolute** `FromModule` gates.

## `content/` and `documents/`

| kind | rows |
|---|---|
| domain | the 18 `arcana/idea/Discipline/magic-*` rows (the keys the pack's own `Grid` derives), the 5 controller templates at `arcana/idea/cmd/magic/` |
| command-view | `arcana/cmd/magic/{cast,spells,study,zap,recharge}` |
| settings | `magic` — the casting dials (merge-missing) |
| descriptor-banks | `amulet`, `potion`, `ring`, `scroll`, `spellbook`, `wand` — the pools an unidentified item draws its appearance from |

## Tests

`source/**/__tests__/` — run by `pnpm -r test` (this package's `vitest run`)
and routed by `pnpm test:near` when a pack file changes. A pack test
imports `@saxonberg/server/test-bootstrap` like every runtime test.

See `docs/subsystems/content-packs.md` § The capability rung and
`docs/subsystems/magic-items.md`.
