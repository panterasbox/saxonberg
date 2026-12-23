# cultures

The canonical cultures — what a people learned together from living under
shared conditions (culture-language; [culture-slate](../../../docs/slates/world/culture-slate.md)).

## One folder per culture

Everything that is one culture's own sits in its folder under `/culture`,
each piece in its kind's own folder inside (culture-slate ruling 30):

```
content/ninefold-hold/cultures/ninefold-hold.yaml   → /culture/ninefold-hold/cultures/ninefold-hold
content/ninefold-hold/languages/hold-tongue.yaml    → /culture/ninefold-hold/languages/hold-tongue
content/ninefold-hold/scripts/tally.yaml            → /culture/ninefold-hold/scripts/tally
content/terminus/cultures/terminus.yaml             → /culture/terminus/cultures/terminus
```

A folder means only who may edit it: the Minister may give a deputy one
culture, which is then one title over one extent. The map link is the
culture's `homeland:` field, and kinship is `relations:` — never the folder.
The installer recognizes a kind's folder (`cultures`, `languages`,
`scripts`, `name-banks`) at any depth of a pack's tree, so no folder here is
a template row.

## What ships

- **Ninefold Hold** — conditions in the world's vocabulary (underground;
  scarce light, fuel, raw food, housing and wood; abundant stone, ore and
  metal; alpine rangeland above), a fiercely traditional and proprietary
  ethos, the Stubborn and Candid seed, the naming pattern (a personal name
  and the hall the family cut), **the hold tongue** (its sounds, a core of
  words each citing the claim it expresses, and the two set phrases the city
  knows by sound), **tally script** and **First Cut** on 1 Ingot.
- **Terminus** — the city every alpha player is raised in. Its map is not
  built yet.
- **Two localities**: `/address/ninefold-hold` (empty, a bounty) and
  `/address/terminus` (the reference world's localities beneath it ship
  with the test-only `test-fixtures` pack).

The trade tongue, braille and cipher are the platform's
(`/platform/languages/trade`, `/platform/scripts/…`).

## The gate

`pnpm -C packages/server lint:cultures` checks every culture, language and
script: conditions in the world's vocabulary, every `expresses:` citing a
claim the culture makes, every core word and phrase fitting its language's
sounds (`loan: <reason>` excuses one), the ethos's rules (one pole per axis,
three points at most, a fierce pole counting two) and unique language
handles.

## Who may edit

`/culture` is the Ministry of Culture's (Offices Act S.12); the Prime
Minister holds the pen while the seat is vacant.
