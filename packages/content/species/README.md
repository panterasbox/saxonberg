# @saxonberg/content-species

The **species** content pack — the species roster, distributed
as pure data (zero TypeScript). ⭐ Names follow culture, never species: the
name banks are the `cultures` pack's, one per culture (culture-language D2).

Contents:

- `elsewhere/stuff/content/idea/species/` — the `Species` + `Clade` taxonomy
  tree (`/stuff/idea/species/...`). Kingdom `Clade` folders (`animalia`, `plantae`,
  `fungi`, `constructa`) and the `Species` leaves under them. Installed
  as ordinary `domain` rows (the `domain` content kind).

A file's folder is its address, and `elsewhere/stuff/` holds what this pack puts
on `/stuff`, which is not its own ground
(`elsewhere/stuff/content/idea/species/.../sapiens.yaml` → `/stuff/idea/species/.../sapiens`).

Species reference `BodyPlan` (`/lib/body-plans/...`) and `Material`
(`/lib/material/...`) singletons by path; those resolve on read and live
in the kernel seed tree / the `base-library` pack respectively, so they
are intentionally **not** bundled here.

The pack is installed into the running game by the kernel's `PackApi`
installer (boot-time reconcile + the `pack sync` dev verb). The pack files
are the **source of truth**; the database is a derived install. See
`pack.yaml` for the manifest and `docs/subsystems/content-packs.md` in the
server repo for the design.
