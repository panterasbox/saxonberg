# trade-bottling

The bottling trade: it **fills vessels**. It does not make
them and it does not make what goes in them — that is the trade-as-
process rule, and the can-making and refining trades are both gaps
today (see `docs/slates/trades/aluminium-can-slate.md`).

Ships: the sodas (tagged `carbonated`) and what each is once it goes flat,
cranberry juice, the recipes that carbonate them, `crush-ice`, the empty
`can` and `mixer-bottle`, the bottling board and the `ice-bag`. The filled
bottles, `can-of-cola` and the `soft-drink` recipe are goods, and ship in
`cuisine`.

## ⭐ The standard: a product is a vessel, filled

> **A bottled product `extends:` one of this pack's vessels and states the
> fill**: `interiorMaterial` + `interiorAmount`, `open: false` and a
> `censusKey`. Who makes it is said by the Stock that names it as a line.

`can.yaml` here (the empty) and cuisine's `thing/drink/can-of-cola.yaml`
(the same vessel, filled and seamed) are the pair to read. Three properties are load-bearing:

- **`closure` is construction; `open` is state.** `closure: sealed`
  means gas-tight — it is why fizzy drinks come in cans, and it is a
  fact about the vessel that never changes. Whether the lid is on is
  `Sealable.isOpen()`, which the pour verbs ask. **An empty can is an
  opened can.**
- **A vessel row authors no `censusKey`.** The census counts *product*;
  an empty derives `vessel:<keyword>` from state, so nothing can target
  it and the sweep never mints empties. Empties come from drinking.
- **The vessel is the input of the trade that ships it.** When the
  filling recipe lands it will claim a clean empty from a pool — the
  same mechanism the bar's glasses already use — so these rows are the
  stack the line draws from, not decoration.

A future can-making trade takes `can.yaml` back upstream; nothing about
the standard changes when it does.
