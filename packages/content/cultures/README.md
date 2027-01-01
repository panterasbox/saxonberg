# cultures

The canonical cultures — what a people learned together from living under
shared conditions (culture-language; [culture-slate](../../../docs/slates/world/culture-slate.md)).

## One folder per culture

Everything that is one culture's own sits in its folder under `/culture`,
each piece in its kind's own folder inside (culture-slate ruling 30):

```
documents/ninefold-hold/cultures/ninefold-hold.culture.yaml     → /culture/ninefold-hold/cultures/ninefold-hold
documents/ninefold-hold/languages/hold-tongue.language.yaml     → /culture/ninefold-hold/languages/hold-tongue
documents/ninefold-hold/scripts/tally.script.yaml               → /culture/ninefold-hold/scripts/tally
documents/ninefold-hold/name-banks/ninefold-hold.name-bank.yaml → /culture/ninefold-hold/name-banks/ninefold-hold
documents/terminus/cultures/terminus.culture.yaml               → /culture/terminus/cultures/terminus
documents/terminus/name-banks/terminus.name-bank.yaml           → /culture/terminus/name-banks/terminus
```

A folder means only who may edit it: the Minister may give a deputy one
culture, which is then one title over one extent. The map link is the
culture's `homeland:` field, and kinship is `relations:` — never the folder.
A document's kind is the last part of its name (`.culture.yaml`,
`.language.yaml`) and never its folder, which is only its address. A culture's
rows sit at their own path under `content/` (`content/ninefold-hold/idea/material/brakk.yaml`).

## What ships

- **Ninefold Hold** — conditions in the world's vocabulary (underground;
  scarce light, fuel, raw food, housing and wood; abundant stone, ore and
  metal; alpine rangeland above), a fiercely traditional and proprietary
  ethos, the Stubborn and Candid seed, the naming pattern (a personal name
  and the hall the family cut), **the hold tongue** (its sounds, a core of
  words each citing the claim it expresses, and the two set phrases the city
  knows by sound), **tally script**, **First Cut** on 1 Ingot, and its
  **names** (given names in the hold tongue's sounds; the nine halls). And
  **brakk**, its beer: the wort, the ferment, both recipes, and how the Hold
  sets a place.
- **Terminus** — the city every alpha player is raised in, and its **names**:
  from everywhere, one bank tiered common · uncommon · rare (80 / 17 / 3),
  a hold name now and then at the rare tier. Its map is not built yet.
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
three points at most, a fierce pole counting two), unique language
handles, and every name bank: it names its culture, its names keep the
culture's naming pattern and its language's sounds (`homage`/`loan` excuse
one, at the rare tier only), and no bank holds a Tolkien name.

## Who may edit

`/culture` is the Ministry of Culture's (Offices Act S.12); the Prime
Minister holds the pen while the seat is vacant.
