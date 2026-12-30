# What in the kernel belongs in a content pack

> **Status: OPEN** — captured 2026-12-13 at the alpha-places /finalize (MR !870).
> **Maturity:** seed · 2026-12-13
> **Size:** a sweep build (census first)
> **Seeds:** the owner, in review of !870, after the PM's bell and flag were found in `packages/server`: *"my larger
> problem isn't that you tried out some ideas that dont make sense but its that I'm seeing this stuff in kernel level
> code … if I was seeing it in content packs I wouldn't flip out as much … the stakes just wouldn't be as high because
> its opt in content"*; then *"I'm more curious about what else in the main package should be in a content pack but we
> can do that sweep later"*.

## The test

The requirements skill's Placement test, asked per piece: **would someone running a private copy of the game want
this?** If most would not, it is a pack's — its classes, rows and logic ship in a capability pack, and the kernel keeps
only the generic seam the pack plugs into. ([the-show-as-a-pack-slate](../platform/the-show-as-a-pack-slate.md) is the
first carve-out on this test.)

## Why it happened (the alpha-places finding)

The build's requirements Placement said *"the flag and the bell are the kernel's"* for a reason that argued for a
separate class, not for the kernel; the plan's New-substrate table had no *kernel or pack* column, so every piece a room
needed defaulted into `packages/server`; and the owner's host-flag rulings were put as *a field on X, or a class of its
own?*, never *kernel or pack?* (Both were ripped out in review.)

## Candidates found by alpha-places (a start — the sweep's first job is a census)

- `hints.tpa-jump` declared on `MobileMixin` — a TPA word in the kernel's movement mixin. *(Retired by the !861
  reconcile in favor of `EnvironmentMixin.teachOnce`; confirm nothing else TPA-named sits on a kernel mixin.)*
- `OnAirSign` (and the broadcast desk) in `mud/platform/thing/` — the show's; already listed for
  [the-show-as-a-pack-slate](../platform/the-show-as-a-pack-slate.md).
- The platform kind `/platform/idea/kind/office-appointed` stating `banksAt: goodkin` — the platform pack naming a
  corporation.
- `fasttravel.bornWithNodes` / settings in pack zero that cite a locality's rows (the !861 merge moved born-with to the
  lounge pack — check the rest of `platform/content/settings/` for the same shape).

## The sweep (sketch)

1. Census: every kernel class, mixin, Api static, setting key and platform-pack row; tag each *engine* (any game wants
   it) or *content* (one world's). A lint can carry the tag list (census, then ratchet: the count of content-tagged
   kernel pieces may only fall).
2. Move the content-tagged pieces into the packs that own them (the capability rung — a pack may ship classes, `lib/`
   substrate and rows, never an Api or a logic singleton; a piece whose logic lives in an Api is a split first).
3. A plan-skill change: the New-substrate table gains a **kernel or pack** column answered per piece, and a review
   question asks it of every new kernel class.
