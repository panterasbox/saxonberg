# Story bible audit, 2026-12-21: drift against the current design

> **Status: OPEN.** Ran 2026-12-21 under the new rule that the bible is the canon and a lore decision is not done until
> the bible has it ([culture-slate](./culture-slate.md) § The story bible is the canon). It was a read-only agent pass
> over all 1,929 lines of [story-bible.md](../../story-bible.md), checked against the slates, the law pack and the
> subsystem docs. Spot-checked by the master session (the 12× clock, the identity-blind aether, the bible's "no
> archwizards", the Eternal City as Terminus's nickname): all confirmed.
> **Left:** calls 5–27 (§ B). **Done 2026-12-21:** § A applied (except the broken gazetteer references, still to
> find); calls 1–4 ruled and written into the bible's head (*Canon rulings of 2026-12-21*); the Cultures index added.

**Confirmed with no conflict:**
- the three names: the bible's one *Saxonberg* means the platform;
- no evil people (the framing has drifted; § A);
- the five corpos.

## A. Mechanical fixes: no ruling needed (the master session applies them)

| bible lines | the fix |
|---|---|
| 3–7 | "living draft… Edit freely" → the canon rule |
| 9–11 | sibling paths `docs/slates/builds/` → the current slate tree; add culture-slate and language-slate |
| 188–189 | drop the retired `hydratorClass` |
| 266 | "17 dispositions" → 19 |
| 257 | alignment derived "from the chronicle" → from tropes (alignment-slate § Reconciled 2) |
| 273–283 | alignment's uses: add **sides** (alignment-slate A4) |
| 306–308 | "the consumer house filling" first → the Capital House first (go-live § 14) |
| 653–654 | "the 12x clock" → 4.25× (a game year is about 85 real days) |
| 872–873 | drop the aether's "born-with apps" (aether-devices § 12.1: nothing runs on the person) |
| 1006 | the returned "playable" → playable in time (NPC-only at launch) |
| 1148 | "the latent **Hollow**" vs "Moloch" elsewhere → one name |
| 1213–1227 | gazetteer: add Market Street, the City of Saxonberg, the Pantera's Box Lounge (and its arrival mystery); mark campus and Terminus entries as beta; fix three broken references |
| 1224 | "The Lounge" → the Pantera's Box Lounge |
| 1226 | TPA terminals → the lounge console, Market Street, Saxonberg (moderators' ticket) |
| 1231 | the bar cast → Tolla, Jory, Wren, Bev, Ambrose; Dave as now designed; add Stew and Pilot; Mara, Remy, Sloane and Augie retired |
| 1236–1240 | factions: add the Exchange, the TPA Authority, the Constabulary and Moderators' Guild |
| 1266 | "a named attuned… only if needed" → index Wren |
| 1751–1754 | an office is held by an account's Compact character (Offices Act 1–2) |
| 1922–1923 | culture, not species, carries the persona |
| (new) | **a Cultures index** (Ninefold first, the four other bar cultures, the unnamed Eternal City default, the attuned-culture note); **the Ministries** (Engineering; Culture, editorial by law); Ninefold's dates on the Charter calendar |

## B. The owner's calls

The four the audit ranks biggest come first.

1. ✅ *Ruled: the Eternal City and Market Street are the alpha's, lore after it; after the alpha "Eternal City" appears in no content. Nicknames are the players'.* **What "the Eternal City" means** (bible 686–699, 817–818, passim). The bible says it is the ancient **dead** city
   under the University, whose name the University keeps. Place-names-slate § The fixed points and the new bar canon say
   it is what everyone calls **Terminus**, its living nickname (*"why is it eternal: it has never fallen…"*, an open
   seed). Does Terminus's nickname inherit the ruin's name, or does the lore change?
2. ✅ *Ruled: Terminus's government is not the Compact.* **The fiction's government versus the real Compact** (1223, 1238, 1318–1348, 855–868). The bible's Seat of
   Government sits in Terminus with five seats held by a steward, and presents the fiction as the real Compact's
   structure, which its own projection stack (33–37) forbids. The real Compact has the founder as PM, the Capital House
   live first, and **the City of Saxonberg as its seat**. Rebuild these sections with the fiction's chartered order kept
   separate.
3. ✅ *Ruled: attribution without authentication; the honest count on one membership per human.* **The aether is no longer identity-blind** (887–894, 925). The bible's reason the honest count must exist is that
   the network cannot tell who is real. The second postulate now says *every message carries its true sender*, and the
   Exchange is the identity authority. Rewrite as *attribution without authentication*, and re-ground the honest count
   (for example on one membership per human, constitution I.1)?
4. ✅ *Ruled: provisional, a total rewrite for economic needs once the trades ship.* **Geography** (67–89). The bible has one watershed, the ocean crossed only by TPA, the rivers Marrow and Mere, and
   Terminus as the name of the whole known world. The engine now models ships and voyages, three basins, and other
   worlds. The shipped rivers (Kestrel, Delight) are test harness. Which names does the beta keep? And "Terminus" goes
   back to meaning the city only.

The rest:

5. **"Realm"** (33–37, 108, 116, 383, 1696–1731): the bible uses it for a government or region. Place-names-slate says
   a realm is one hosted world, never a polity, and the Terminus Charter says "Realm of Terminus". Which word, then a
   sweep.
6. **"Metaverse"** (27–37): the real plane above the fiction here, the in-fiction cosmos in arcane-science (*Coordinated
   Metaversal Time*). Which meaning?
7. **The multiverse as "nothing past the stage gets built"** (49–55) versus worlds, planets and interplanetary travel
   in the engine. Keep the restraint on authored content and drop "nothing gets built"?
8. **Magic** (133–135, 1903–1906): the bible equates it with code and leaves "is spellcasting separate?" open. The
   design separates wizardry (authoring, the real plane) from in-fiction magic (a science). Close it?
9. **Wizards and archwizards** (166–197): "wizards make, institutions govern, never one hand" and "no archwizards at
   all" against the PM and the Minister of Engineering as archwizards. Fiction-only lore, with the real plane
   described separately?
10. **Alignment's framing** (201–211, 255–263): "locked Good" with a Good↔Evil position, versus alignment given and
    never graded, and the pantheon as an optional pack with demigod affinities.
11. **Patrons at char-gen** (557–566) versus joining a faith (faith-slate).
12. **The three stocks' names** (231–232, 309): play · make · fund versus *standing* and the chamber decided by who you
    work for.
13. **The calendar's year** (644–650): is the live clock's year the Charter count (DefaultCalendar starts at year 1)?
14. **The Fallow as undatable** (644, 783–786) versus Ninefold's carved count dating it from outside. Allow dates from
    the hold's count as an outside record?
15. **"The Recognition"** versus the real phase **Ratification**: the fiction's name for it, or rename?
16. **"The Charter"** (the fiction's constitution, year 0) collides with the real Terminus Charter act.
17. **The Widening means implants for all** (823–828, 876–877, 903, 1111–1116) versus the phone as the default carrier
    and the implant elective. Recast as the field reached through devices?
18. **The wire and the field** (896–916): the wire "implant-blind" and drained dead zones versus the postulate (any
    carrier reaches any other; silence rare and posted).
19. **A pre-industrial material world** (924–933) versus epochs as prime movers and the electric grid. Vary the epoch by
    locality and culture (the ethos's Change axis)?
20. **What the corpos took** (1631–1635), "the implant supply chain, money rails", versus the Exchange and the Central
    Bank.
21. **The campus cast** (1232), including Dr. Vance "a ghoul" (ghoul is out of the core roster): mark as beta.
22. **The mining folk, the Delving, "Gnometown"** (1733–1743): harness-era content, though its occupational-culture
    framing fits the new model.
23. **The Lands & Works office and the Warden of the Marches** (1745–1757): not among the real offices. Map them, or
    fiction-only?
24. **The Holodeck as "traceless"** (1769–1775) versus sandbox.md (records persist with the wire mark).
25. **Promotion from wire to field as an executive act** (1783–1795) versus admission by law (the Terminus Charter).
26. **Newcomers begin in the Marches** (110–112, 1810) versus waking on the lounge's cushions; **campus dorms as the
    first home** (1797–1808) versus everyone living in the lounge at alpha. Mark the ladder as beta and later.
27. **"Terminus is the only true city"** (114) versus Saxonberg and Market Street.
