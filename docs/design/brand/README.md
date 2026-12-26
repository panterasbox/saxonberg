# Brand marks

Six SVGs, all `viewBox="0 0 100 100"`, no external dependencies. Drop them into
either repo as-is or inline them.

| File | Use |
|---|---|
| `saxonberg-rings-white.svg` | The mark standalone — banners, the flag, headers on Old Glory Blue |
| `saxonberg-rings-mono.svg`  | Inherits `currentColor` for the ink; set the casing var for the ground |
| `saxonberg-seal.svg`        | The mark **applied** — for sitting on a blue surface it does not own |
| `panterasbox-hex-white.svg` | Studio mark standalone |
| `panterasbox-hex-mono.svg`  | `currentColor` version |
| `panterasbox-seal.svg`      | Studio mark applied |

## The one rule that governs all of them

**Red never touches blue.** White is the separator, exactly as on the flag. That
is why the applied versions are seals rather than plain red marks: the white rim
is simultaneously the required separation and what makes the mark read as struck
rather than printed. Never place `saxonberg-rings-white.svg` recoloured to red
directly on the blue field — use the seal.

## Standalone vs applied

- **Standalone** (white on blue) is the mark *itself*. Use where the mark owns
  the surface.
- **Seal** (red field, white rule and figure) is the mark *applied*. Use where it
  sits on a surface it does not own — a blue page header, a document, a favicon.

## The casing is structural, not styling

Each ring carries a ground-coloured stroke beneath its ink stroke. That casing is
what interrupts the ring passing underneath — without it three same-colour rings
simply stack and no crossing reads at all.

So **the casing colour must match whatever is behind the mark.** In
`-white.svg` it is hard-coded to `#002868`. On any other ground, edit that
value or use the `-mono` version, which exposes it.

## Topology

Genuine Borromean: each ring passes over one neighbour and under the other, so
**no two are linked yet all three hold** — cut any one and the remaining two fall
apart untouched. That is the Make / Fund / Play argument, and it is only true if
each pair is *consistently* one-over-the-other. If you edit the paths, both
crossings of a given pair must stay the same way round; alternating them links
that pair and the claim becomes false.

The hex is the same argument in a different form: a regular hexagon divides into
exactly three rhombi and no other equal division exists — three is not imposed on
the shape, it falls out of it.

## Geometry, if you need to regenerate

Rings: `R = 26`, centres `33` apart on an equilateral triangle (vertices taken
off the circumcircle at 210° / 330° / 90°), ink stroke `4.7`, casing `× 2.55`.
Measured against `docs/compact/manifesto/background.png`, the existing flag.

Hex: pointy-top, the three rhombi scaled `0.895` about their own centroids to
open the gaps.

## Small sizes

Both hold to 16px. The seals carry no rim lettering — two concentric rules read
as struck on their own, and the words crowded the figure.

## Which name, which mark (2026-12-11)

The owner: *"the saxonberg logo is the one I want people to remember and associate with the engine … pantera's box is
my studio and its the gitlab org and all development is framed around pantera's box building saxonberg … I don't want
to 'claim' saxonberg because its meant to be federalized and distributed, I only claim the Pantera's Box arm, which also
happens to be the trunk."*

**The shape is Blender's, not Larian's.** The Blender Foundation stewards open-source software and Blender Studio makes
films with it, to prove the tool and push it forward. Here **Saxonberg is the engine**, **Pantera's Box is the studio
and the flagship realm that dogfoods it**, and the game is the vessel that shows the engine off.

| the subject is… | the name | the mark | where |
|---|---|---|---|
| **the engine** | Saxonberg | the rings | the repo and README, the docs, "built on Saxonberg", the game's title screen, Steam later |
| **the people and the organizing** | Pantera's Box | the hex | the GitLab org, the Discord, the community and its Compact, the flagship realm, merch, "a Pantera's Box production" |
| **the owner** | Bobalu | the avatar | the show, the streams, the owner's own voice |

Both marks make the same argument: the rings are three that hold only together (Make · Fund · Play); the hex is three
rhombi that fall out of the shape. The hex also *is* a box, drawn in isometric.

- **The Discord is the studio's**, so it wears the studio's face: named Pantera's Box, **the hex as its icon**, and the
  rings in the banner with the line *"Pantera's Box — the studio building Saxonberg, an open-source engine for governed
  worlds."* People join the studio and meet the engine. (Today it shows the rings as its icon — the reverse.)
- **The website already follows the rule**: panterasbox.com is the studio's front door, and it shows Saxonberg off.
- **Saxonberg is held in trust, not claimed.** The studio registers the name and holds it as **steward**, under a
  permissive trademark policy: anyone may say *built on Saxonberg* or *a Saxonberg realm*; nobody may call their own realm
  or fork *Saxonberg* or pass it off as the official one ([running-your-own.md](../../policies/running-your-own.md)). The
  mark can move to a foundation or the Compact if Saxonberg outgrows the studio — that is how Rust, Python, Firefox and
  Blender keep an open name open. Pantera's Box and Bobalu are the studio's and the owner's outright.
- **Merch is the studio's** — the hex seal on a hoodie is a Pantera's Box shirt.

## Names inside the game (2026-12-11)

**Decided:** the owner's production company in the game — today *Bobalu Smallberries Productions*, the show's crew and
its moderation seat — becomes **Pantera's Box** plus a suffix. The owner: *"I'm gonna need discord mods … my personal
staff is also gonna mod my discord that's part of their job if they apply for it. and the Discord is named Pantera's Box.
so that kind of settles that, just the actual last part of the name if we append anything at all. I do kind of like
'studio' because it works for broadcast studio and game studio."* **Decided: Pantera's Box Studios** — plural (the owner, 2026-12-11: *"it's Studios plural"*). The staff's job includes moderating the Discord.

**Still open:**

The owner: *"I keep trying to decide how much I want my name to be my brand in game, I dont really … we dont have to
decide today but this is the stuff I'm wrestling with."* The pieces on the table:

- the studio is **Pantera's Box**; the game instance is **mud.panterasbox.com**; the game itself is, *"for lack of a
  better name"*, **Pantera's Box MUD**; the lounge is **the Pantera's Box Lounge**;
- the viewer's stream app might be **the Smallberries app** — or the owner's name stays out of the game.

## The word under the rings (2026-12-26) **[PROPOSED — for a jacket; the owner has not picked]**

**SAXONBERG in all capitals, Roman inscription lettering, bold, spaced a little** (Trajan or Cinzel; where a printer has
neither, Neutra Titling or Jost Bold). It fits the city's Greco-Roman, Washington look; there is no *g* to hang off one
end; and a Roman O is nearly a circle, so it echoes the rings. White on navy, with the gaps at the crossings transparent.
The table above gives merch to the hex, so rings on a garment are the owner's own exception.

