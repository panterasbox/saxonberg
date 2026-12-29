# trade-cooking

The cooking trade, a **capability pack** since libations: the trade's own steps `cook` and `plate` (`content/trade/cooking/cmd/crafting/` + `src/idea/cmd/crafting/`), the `cook-pot` row (whose `capabilities[].verbs` names what the pot confers) and the `kitchen` bundle, the cuts, the `sack` preset, and the recipes for what a kitchen does to matter before it is a dish (rendering, salting, smoking, pressing oil). The dishes, the pantry's sacks and the syrup are goods: they and their recipes ship in `cuisine`, which depends on this pack and never the other way (`lint:goods-packs`).

`src/` ships the classes only this trade names: `CookPot` (the build
vessel + `pot` tool — the kernel knows a pot only by the capability the
ROW authors) and the `cook`/`plate` controllers.
