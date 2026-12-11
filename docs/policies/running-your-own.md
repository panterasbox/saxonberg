# Running your own Saxonberg

> **2026-12-11.** Saxonberg is in **alpha**: running your own copy is allowed and not yet supported.

Saxonberg is open-source software. Pantera's Box runs one copy of it at mud.panterasbox.com. You may run another.
This page says what that means before you start.

## You may run it

- The code is licensed under the **GNU Affero General Public License v3** ([LICENSE](../../LICENSE)). You may run it,
  change it and share it. If you change it and let people play on your copy, you must offer them your changed source —
  that is the AGPL's one extra condition.
- The game's content in this repository — the packs, the law, the wiki — comes under the same license unless a pack says
  otherwise. You may install our packs, and you may adopt our constitution, amend it, or write your own.

## The names are ours

**Saxonberg** and **Pantera's Box** name the platform and the community that runs it. Your copy needs a name of its own.
Say it runs on Saxonberg, if you like — do not present it as Saxonberg or as Pantera's Box.

## Your copy is a separate sovereign

A copy is its own realm, with its own polity — its own Compact if it wants one, or none. **Nothing crosses between
realms:**

- Characters, money, holdings, titles and records do not move between your realm and ours. Bringing them in from
  another realm is counterfeiting, not migration.
- **Standing does not cross.** Standing earned in Pantera's Box — capital standing included, and the money behind it —
  belongs to Pantera's Box's polity. Your realm's standing starts from zero, under your rules.
- If your realm takes real money for anything, that is yours to answer for, under your own terms.
- Your players' personal information is yours to keep, under a privacy policy of your own.

## What isn't ready yet

Saxonberg is built to run one realm today, and some of it assumes ours:

- **Sign-in** uses Google, so you need a Google OAuth app of your own; there is no local sign-in yet.
- **The database** is set up for MongoDB Atlas; a self-contained container is designed, not built.
- **The streaming integrations** (Twitch, YouTube, Kick) need keys of your own; without them, turn them off.
- **Some content and setup are ours by name.**

We do not support other copies during the alpha. Read the code, expect rough edges, and file real defects on the
repository's issue tracker.

## Later

What we plan to offer, none of it built yet: **managed hosting** (we run your realm, for the cost of hosting plus our
work), **moving a realm** between self-hosting and managed hosting and back out again, and a **directory of realms** in
the game's front door, listed against a published standard. See the
[distribution and hosting slate](../slates/platform/distribution-and-hosting-slate.md).

## Contact

bobalu@panterasbox.com
