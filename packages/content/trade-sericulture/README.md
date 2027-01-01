# trade-sericulture

The sericulture trade — ⭐⭐ **the RGO whose take ends the animal.**

A tray of silkworms eats cut mulberry leaf for about a month, ages by the
warmth of the room it stands in, molts four times, wanders, and spins.
The cocoons must then be stifled — held hot enough, long enough, to kill
the pupa — within about ten days, or the moths break the thread on their
way out and lay the next lot where they stood. That deadline is the
trade's one decision: what you stifle becomes silk, what you keep becomes
seed, and the heaviest you keep raise the next generation by the
breeder's equation, R = h²S.

It ships **one verb**: `put` an egg lot, leaf and a brush in a tray; `get`
the cocoons out; `put` them in an oven; and `unwind` them onto a reel —
the trade's own act (it borrowed fishing's `reel` until controllers-are-io
D19), afforded by the reel.

## What is here

- `source/lib/Rearing.ts` — `RearingMixin`: the population as the tray's
  state. Degree-day ages off the tray's own temperature trajectory,
  feeding as a soft limit, molts, wandering and the spin; the seeded
  disease nothing reports; three heft stacks and frass at the end.
- `source/thing/RearingTray.ts` — the host. Adopts an egg lot on `put`,
  reads the worms in words on `look`. `KeptRearingTray` is the persistable,
  singleton fixture a silk house props.
- `source/thing/EggLot.ts` — strain, where and when; the winter a one-brood
  race needs; the spoiler load.
- `source/thing/Cocoons.ts` — a heft stack, with every fact about it as
  stack identity.
- `source/idea/Strain.ts` — reference data: color, broods, h², mean and
  spread of the shell.

Subsystem doc: [docs/subsystems/sericulture.md](../../../docs/subsystems/sericulture.md).
