# @saxonberg/content-base-library

The **base-library** content pack — foundational substrate content for
Saxonberg, distributed as pure data (zero TypeScript).

Contents:

- `elsewhere/stuff/content/idea/material/` — the `Material` catalog
  (`/stuff/idea/material/...`).
- `elsewhere/stuff/content/idea/biome/` and the `biome.yaml` beside it — the
  `Biome` catalog (`/stuff/idea/biome/...`).
- `quantity-tags.yaml` — the quantity unit tag tables.

A file's folder is its address, and `elsewhere/stuff/` holds what this pack
puts on `/stuff`, which is not its own ground
(`elsewhere/stuff/content/idea/material/bulk/water.yaml` → `/stuff/idea/material/bulk/water`).

The pack is installed into the running game by the kernel's `PackApi`
installer (boot-time reconcile + the `pack sync` dev verb). The pack files
are the **source of truth**; the database is a derived install. See
`pack.yaml` for the manifest and `docs/slates/platform/content-packs-slate.md`
in the server repo for the design.
