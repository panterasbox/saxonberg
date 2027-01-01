/**
 * ⭐ **The enumerating audit** — every field a `<composition>` panel can
 * surface, with its declared reveal level.
 *
 * Acceptance criterion **28**, and it is not optional.
 *
 * ## Why this file exists
 *
 * The reveal model **fails open**: an untagged field is level 0. That
 * decision is deliberate (default-spoiler would empty every panel until
 * several hundred mundane fields were tagged, and would train authors
 * to tag reflexively rather than thoughtfully), but it has a real cost
 * that is not being papered over: **a newly-added spoilery field is
 * visible until somebody tags it.**
 *
 * This is covered the way the sandbox boundary exemptions are —
 * **by enumeration, not inference.** The snapshot below lists every
 * field, so adding one shows up as a diff a reviewer has to look at,
 * rather than as a leak in production that nobody notices.
 *
 * ## How to read a failure
 *
 * A diff here does **not** mean something broke. It means the set of
 * fields the wiki can surface has changed, and somebody has to answer
 * one question about each new line:
 *
 *   > *Is this a spoiler?*
 *
 * Density and hardness are not. A species' resistances are. A hazard's
 * trigger is. A creature's weakness is. If the answer is yes, add
 * `spoiler: <1|2|3>` to that field's `fieldMeta` entry and re-run.
 * If no, update the snapshot.
 *
 * Reviewing the diff IS the control. Skipping it and blessing the
 * snapshot is the one way this file stops working.
 *
 * ## The review log
 *
 * ⭐ Each entry below is the answer this file demands, recorded so the
 * next reader can see the question was actually asked rather than the
 * snapshot blessed.
 *
 * **Alpha money W0 (2026-12-31).**
 *   - `ParcelRecord.coffers` · `coffersServe` — level 0, `powerPayer`'s
 *     level: whose money a piece of ground uses is a line of the title
 *     register, which is public. What the coffers hold is not here.
 *
 * **Sanitation finalize (2026-12-23).**
 *   - `SoilableMixin.carried` — **2**, its sibling `stains`' level: what a
 *     site's dirt carries and whose it was (an infected waste's pathogen,
 *     F4) is exactly what no sense reports and `analyze` is for.
 *   - `SoilableMixin.leftBy` — level 0: who last left a deposit, read only
 *     to fire the `soil` and `tidy` beats (D17); a record of something done
 *     in the open, not a hidden weakness or resistance.
 *   - `EliminationMixin.bladderL` · `bowelKg` · `bowelWaterL` ·
 *     `gutTransitKg` · `urgentDwellS` — level 0, `MetabolicMixin`'s level
 *     (`liquidVolume`, `solidVolume`): a body's runtime state the person
 *     feels, not a hidden weakness.
 *   - `Toilet.flushL` · `Booth.enteredWords` · `Booth.occupiedReason` ·
 *     `KeptAnimal.housetrained` · `ParcelRecord.amenities` · `amenitiesAt`
 *     · `wasteSink` — level 0: authored fixture facts and a parcel's
 *     public utilities, read by using the place.
 *   - `SuppliedMixin.continuous` · `natural` · `suppliedBy` — level 0,
 *     unchanged: the three `WaterFixture` fields moved onto the mixin a
 *     toilet shares with a tap.
 *
 * **Standing W6 — account links (2026-12-16).**
 *   - `AccountLink.*` (`userId` · `provider` · `externalId` · `handle` ·
 *     `displayName` · `givenName` · `profileUrl` · `avatarUrl` · `emails` ·
 *     `channelId` · `purposes` · the grant's `accessToken` ·
 *     `refreshToken` · `expiresAt` · `scopes`) — level 0, the level of the
 *     three profile records it replaces (`GoogleProfile`, `TwitchProfile`,
 *     `KickProfile`, gone) and of `User`, whose provider keys went with
 *     them: an out-of-fiction identity record (`account_links`, sandbox
 *     REFUSE) nothing in play discovers. Whose links a reader may see is a
 *     privacy question the account page answers (only your own), not a
 *     spoiler one.
 *   - Asked here for the earlier standing waves, which left this snapshot
 *     unblessed (it was red at W5's head): `LaborEvent.account` · `actors` ·
 *     `acts` · `clauses` · `paths` · `seconds` (the play bucket's raw
 *     facts, W5, replacing `actor` · `at` · `author` · `kind` · `realAt` ·
 *     `weight` · `zonePath`), `ModerationEvent.actId` · `causeId` ·
 *     `gameAt` (the record as a beat source, W2) — level 0:
 *     out-of-fiction ledger rows and bookkeeping, nothing a fight or a
 *     hunt hides.
 * **Species finalize (2026-12-17).**
 *   - `AcquaintanceMixin._postedPlainlyOn` — level 0: the channels a person
 *     has signed a line on with their name (a join introduces them only
 *     there, chat.md). Chat participation the person did in the open, not
 *     anything discovered by playing; who may read it is a privacy
 *     question, and no reader but the channel's introduction asks it.
 * **Images finalize (2026-12-18).** The `MediaAsset` record retired (an
 * image is an `illustration` document, not a field on a class), so its
 * fields left this list.
 *   - `VisibleMixin.illustrationMarks` (was `illustration`) — level 0: the
 *     marks an individual's own portrait is drawn from, what anyone who
 *     sees it sees.
 *
 * **Privacy holes W6 (2026-12-05).**
 *   - `Ballot.slip` · `Ballot.urn` · `Ballot.rev` and `Vote.secrecy` (which
 *     replaces `Vote.secret`) — level 0, their record's level: out-of-fiction
 *     rows (`ballots`, `votes`) nothing in play discovers. Whether a ballot
 *     names its voter is the STORE's promise now (each secrecy mode stored
 *     honestly, votes.md), a privacy question and not a spoiler one.
 *
 * **Organism sleep (2026-12-04).**
 *   - `Species.sleepNeed` · `sleepBout` · `sleepsStanding` · `sleepDepth` ·
 *     `cover` — level 0, their siblings' level (`sleeps`, `circadianBand`):
 *     how long a kind sleeps, in what bouts, standing or lying, how deeply
 *     and in what bedding is natural history read by watching the animal,
 *     not a weakness a fight or a hunt hides. A light sleeper wakes in
 *     front of you; nothing here is a hidden resistance or vulnerability.
 *   - `SleepRegulation.sleepStampS` · `sleepNextAtS` — level 0: runtime clock
 *     stamps (the `metabolicClockStamp` kind), no authored content.
 *   - `NPC.watch` — level 0: a role's authored hours on watch, the same
 *     public fact as a shopkeeper's shift; you learn it by seeing them there.
 *
 * **Court (2026-12-03).**
 *   - `Case.*`, `Poll.*` and `Ballot.*` — level 0. Out-of-fiction records
 *     (the `case` and `vote` documents and `ballots`); nothing in them is discovered
 *     by playing. Who may READ a case's name or private evidence is the
 *     court's projection (court.md, G3/G4); a ballot's voter is a salted hash
 *     no Api returns, and ballots are deleted when the poll ends (D8).
 * **Hiring (2026-12-01; paths W2, 2026-12-17).**
 *   - `Hire.*` — retired with the `hires` collection: a hire is a `hire`
 *     document at `<org>/hires/<n>` (paths D7), not a record class, so it
 *     has no fields here.
 * **Moderation go-live (2026-11-30).**
 *   - `ModerationEvent.*` and `AccountAddress.*` — level 0. Both are
 *     out-of-fiction records (`moderation_events`, `account_addresses`);
 *     nothing about them is discovered by playing, so there is no spoiler to
 *     tag. Who may READ them is a privacy question answered elsewhere: the
 *     public log is a fixed projection that never names the offender, and no
 *     Api returns an address row at all (moderation.md, D7).
 *
 * **Front-page sources, review (2026-11-29).**
 *   - `PersonaMixin.avatarImage` — level 0: the mark a player CHOSE to show
 *     for their character out of the fiction (a media key), shown to
 *     anonymous visitors on the front page's masthead by design. Nothing
 *     about it is discovered by playing.
 *
 * **Front-page sources W0 (2026-11-28).
 *   - `User.compactPlayerId` — level 0, its `User` siblings' level: which
 *     character an account takes part in the Compact through is that
 *     account's public face by design, never discovery content. Whether
 *     account-level fields should surface at all is a privacy question, not
 *     a spoiler one (account-visibility-slate), and applies to every `User`
 *     field alike.
 *
 * **Decomposition W0 (2026-11-28).**
 *   - `DegradationMixin.degradation` — **1 (name 0)**, the measured-response
 *     tag its siblings carry (`waterAbsorptionCapacity`, `thermalExpansion`):
 *     *that oak rots and iron rusts* is open — the field shows; how fast,
 *     in which ground, is what the probe and the trade teach.
 *
 * **Matter-model overlaps W4 (2026-11-20).**
 *   - `ToxicityMixin.leaches` → `ExtractionMixin.leaches`, its level kept
 *     (1, name 0): the same field moved to the capability that says *what a
 *     wall gives what it holds*. The lead in a glaze is still the thing
 *     nobody tells you.
 *   - `ExtractionMixin.imparts` — **1 (name 0)**, the level the retired
 *     `MaturingMixin.imparts` carried: *that oak gives a spirit something* is
 *     open; the figures are the cooper's and the distiller's.
 *   - `FacedMixin.wallSpent` — level 0: how much of its own give a wall
 *     has spent, per instance; `look` words it (*"less left to give"*).
 *   - `MaturingMixin.imparts` · `charredImparts` · `impartsSpent` ·
 *     `fillCount` · `fillsSinceRefire` · `charLevel` · `impartedFraction`
 *     LEAVE the surface — the cask's character is its wall's now. A
 *     removal, so no spoiler question to answer.

 * **Size and carrying W10 (2026-11-14).**
 *   - `PlacingMixin.shutRegions` — level 0: which buttoned chambers are
 *     shut now, per instance; `look coat` says *(shut)* to anyone looking.
 *   - W10j: `Form.aspect` · `Form.name` · `Form.rigid` LEAVE the surface —
 *     the `Form` Idea retired and a shape is a `shape` document now, which
 *     no panel enumerates. A removal, so no spoiler question to answer.
 *
 * **Client surface (2026-10-31).**
 *   - ⚠ `Corpse.ofIdentityPath` — **`spoiler: 2`**. Whose body it is: the
 *     fact a corpse now tells only to whoever knew the dead (#105). A panel
 *     that printed it would name every stranger's body for free.
 *   - `VisibleMixin.illustrationShape` — level 0: the picture's declared
 *     shape (wide / tall / square) says nothing a look does not.
 *
 * **Cleanliness (the soiling model, the cleansers, the kept places).**
 * Every field level 0 but two, and why:
 *   - ⚠ `SoilableMixin.stains` — **`spoiler: 2`**. A blood stain carries the
 *     bleeder's TRUE type, system and person key: exactly what `analyze
 *     blood <garment>` is for. A panel that printed it would answer the
 *     forensic question for free — the murderer's shirt read without a
 *     reading. `donorIdentityPath` is never surfaced by any line.
 *   - `Recipe.soils` — `spoiler: 1, spoilerName: 0`, its recipe siblings'
 *     tag: *that a making dirties you* is public; how much is the trade's.
 *   - `SoilableMixin.deposits` / `.fixedDeposits` / `.washes` / `.heat` —
 *     runtime state read out in words (*soiled, bloodied and greasy*; the
 *     clean tiers), never as figures; what an act did, visible to anyone
 *     who looks.
 *   - `DirtKind` ×9, `Cleanser` ×9 — the vocabulary rows: what a dirt is
 *     called and what lifts it; what a cleanser does and to what. The
 *     requirements' own table (§ 6) is the content; the chemistry is the
 *     lesson, and the textiles band reads it before a wash.
 *   - `Material.combustionProducts` / `.flammableLimit` /
 *     `.vaporLPerLPerHour` / `.vaporMaterial` / `.ashFraction` —
 *     `spoiler: 1, spoilerName: 0`, the tag `heatOfCombustion` and
 *     `toxicity` carry: that sulfur burns to something, that a dust can
 *     flash, that a fuel leaves ash is public; the figures are measured.
 *   - `MaturationProfile.offGas` — level 0: what a vat breathes is what
 *     the nose and a shut room tell you; `WaterFixture.hardnessDgh` —
 *     level 0: the tap's own look line says *soft* or *hard*.
 *   - `Garment.sunYellow` / `.airingStamp`, `BurnerMixin.ashKg`,
 *     `FluedMixin.flueSoot`, `FloorMixin.strewn` / `.stallsStamp` —
 *     runtime state, read out in words (*yellowed*, *caked with soot*,
 *     *rushes strewn*); `FloorMixin.stalls` — level 0, an authored
 *     reference to the herd book whose beasts foul the floor;
 *     `FloorMixin.sweepsInto` — level 0, the row a broom heaps into
 *     (sweepings, the byre's muck): what you get is what you hold.
 *   - `Material.cleanser` — level 0: what a material washes AS (a bar of
 *     soap is soap); the row it names loads with it (cleanliness B50).
 *   - `Tariff.serviceDisciplines` — level 0: which trade answers a paid
 *     service is posted on the slate; `KeptDoor.keptBy` — level 0, the
 *     house whose doorman keeps the door, which the doorman says himself;
 *     `Copper.copperLit` / `.heatsToK` — level 0: a copper's steam and the
 *     heat of what you draw from it are what anyone standing there feels.
 *     (Retired by thing-rows W5: the copper's fire is a `Burner`'s now, and
 *     its fields are the burner's.)
 *   - Retired: `HygieneMixin.washedAt` — the hands clock, deleted;
 *     `DressingMixin.dressingQuality` — authored, now derived from the
 *     dressing's clean tier (a row could claim a sterile bandage).
 * **The rubber build (construction, W0: 2 fields).** Both level 0:
 *   - `AtmosphericMixin.roof` — what is over a place, as its sibling
 *     `enclosure` is what is around it: a material and a thickness you
 *     can walk in and look up at.
 *   - `Structure.levels` — which of a building's places stand on which;
 *     you learn it by climbing the stair.
 *   - (W2) `Material.lightAbsorption` — how much light a thickness of it
 *     passes: you hold a pane up to the sky and see.
 *   - (W4) `Material.elasticity` — how far it stretches and springs back:
 *     you pull it. `Material.crosslinking` — ⚠ arguably a spoiler (it is
 *     the cure's whole curve), and deliberately level 0: the trade is a
 *     curve you find by firing, and the requirements rule there is no
 *     knowledge gate; a published curve is inquiry-slate's.
 *
 * **Food and drink.**
 *   - `EdibilityMixin.pinch` and `Recipe.pinch` — level 0: how much of it a hand
 *     takes is what your own hand does the first time you `season` anything.
 *   - `EdibilityMixin.sensations` — `spoiler: 1, spoilerName: 0`, the tag
 *     `tastes` carries: that a pepper does something to a mouth is public, and
 *     how much is for the mouth to find.
 *   - `Recipe.stages`, `.portions`, `.portionNoun`, `.portionKg` — 1, as the
 *     recipe's other workings are; `.servedHot`, like `.served`, is table talk.
 *   - `PortionedMixin.*`, `Discipline.verb` — level 0: you count the slices, and
 *     the verb is typed. `FreshnessMixin.imparted` — runtime state, read as the
 *     smoke on a ham and the ache after a bad loaf.
 *
 * **Repair — assemblies part two (4 fields, and a relabel).** Every one
 * level 0, and why:
 *   - `DurableMixin.mends` — a thing's mend history. `look` says *It has
 *     been mended (by Berta)* and `analyze condition` reads the rest by
 *     the appraiser's band; the panel shows what a look already does.
 *   - `CraftedMixin.castFrom` (it absorbed `CraftedMixin.castDiscipline`,
 *     review R2-D6) — what a thing was cast from and the trade of the mold
 *     it set in. It is which trade MENDS it, and the mend's own refusal
 *     names that trade; nothing to hide.
 *   - ⭐ The question this build was asked to settle — is an un-revealed
 *     heirloom's name a spoiler? — answered with NO new field: a thing's
 *     proper name is `NamedMixin.name` (already level 0, now composed on
 *     Tool and Weapon), and a part's rides its line. A name is what a
 *     thing is CALLED — *Hollin* on `look`, in the room and in your hands,
 *     and how you ask for it. What a name may hide (where it came from,
 *     who carried it) is the row's prose. The first cut added
 *     `AssembledMixin.seatName`/`.nameGrant`, a second name concept; it
 *     was folded onto `Named` in review, the grant derived from the
 *     reforge's mend record (`MendRecord.nameLost`).
 *   - `Vat.emptySince` (was `Cask.emptySince`) and `Timber.condition` —
 *     the fold-back: the cask's drying clock moved onto every vat, and a
 *     stave's wear is stack identity. Runtime state, read out in words.
 *   - ⚠ The relabel: `AssembledMixin.__validateComposition__` declared a
 *     `const name` above `static fieldMeta` (the dairy's finding, missed
 *     here), so `bill`/`parts`/`joints`/`gauge`/`hands` were filed under
 *     `name.*`. The check sits below `fieldMeta` now.
 * **Storage and the ice trade, W0 (a relabel and one field).**
 *   - The relabel: `AlloyedMixin` split into `CompositionMixin.alloying`
 *     and `TemperedMixin.temper`, each keeping its level-1 tag (the
 *     figure is earned by `analyze chemistry`; that it exists is public).
 * **Ceramics re-plan R1 (one record, by mass).**
 *   - The relabel: `CompositionMixin.alloying` is `CompositionMixin.makeup`
 *     and absorbed `ComposedMixin.composition`. It keeps the level-1 tag
 *     with its name at 0: the fractions of a loaf are as much chemistry
 *     as the carbon in a bar, and the loaf's nutrition LABEL — the
 *     reading the grain chain needs legible — derives from them and is
 *     shown on `look` regardless of this panel.
 *   - `Material.servingKg` — level 1 (name 0), collapsed like the
 *     nutrient amounts and toxin doses it is the unit of.
 *   - `IceBlock.iceQuality` — level 0. The grade is what the eye sees:
 *     black ice is clear and white ice is white, and the trade sold by
 *     it in the open.
 *   - W2: `StoreMixin.lines` — **level 1**. The ledger is the world's
 *     EXACT stock; how much is really in a house is what a stocktake
 *     (`measure stock`) earns by competence, bracketed — the keeper's
 *     book is a claim, the lines are the truth. `capacityKg`,
 *     `stackShapeFactor`, `drainage`, `acceptsPoolKeys`, `initialLines` —
 *     level 0: the size of a house, the shape of a stack, its floor, what
 *     it takes and what it was built with are seen by walking in.
 *   - W3: `StoreMixin.businessPath` / `keeperPositions` / `terms` /
 *     `acceptsLiveGoods`, `StoreBookMixin.storePath` — level 0: who keeps
 *     a house, who may take a deposit and the terms printed on every
 *     receipt are posted at the door; that is what makes them terms.
 *   - W5: `WaterSurface.areaM2` — level 0: how big a pool is, you see.
 * **The dairy (24 fields, and a relabel).** Every one level 0, and why:
 *   - `MaturationProfile.scaldAboveK` / `.leesShare` / `.transforms` — a
 *     profile's curve facts, tagged as its siblings `killK` and
 *     `damageAboveK` already are: the scald is what a thermometer and a
 *     spoiled curd teach, and `transforms` (rennet makes renneted milk)
 *     is the chemistry the trade's own prose states.
 *   - `FractionSchedule.restDays` / `.residueShare` — how long a pan
 *     stands and what share is left as cream: observable by waiting and
 *     by looking at the pan, like `fractions`.
 *   - `RipeningMixin` ×8, `MoldMixin` ×7, `MaturingMixin.batchPeakK`,
 *     `FractionatingMixin.chargedAtS` / `.runResidueFraction`,
 *     `VitalsMixin.vitalsSeededFor` — runtime state and its clocks,
 *     read out in words (`young` · `coming on`; `filled · setting ·
 *     set`) and never as figures.
 *   - ⚠ The relabel: these mixins' `__validateComposition__` declared a
 *     `const name` ABOVE `static fieldMeta`, so the owner scan filed
 *     their fields — and Maturing's and Fractionating's shipped ones —
 *     under `name.*`, and `Material.setDrainSetting`'s `const ok` filed
 *     every Material field under `ok.*`. The composition checks now sit
 *     below `fieldMeta` and the setter declares no local, so the labels
 *     name their owners again.
 * **The grain chain (20 fields).** Every one level 0 except the recipe
 * ceiling, and here is why:
 *
 *   - `ComminutingMixin` ×13 — a mill's throughput, its extraction
 *     range, what it makes and into what. All **observable by using
 *     it**, and `analyze power` reports the rate outright.
 *     ⭐ `tollFraction` is the one worth pausing on, because a miller's
 *     cut is the most suspected number in pre-industrial economics. It
 *     is **not** a spoiler: a multure was fixed by custom or charter and
 *     published. What millers were suspected of was the honesty of the
 *     SCOOP, not the secrecy of the rate — so the rate is public and
 *     the bin is in full view, which is exactly the shipped content.
 *   - `ComposedMixin.composition` — what a food is made of. This **is**
 *     the nutrition label, which the game deliberately shows. Tagging
 *     it a spoiler would hide the one reading that makes the whole
 *     extraction chain legible. ⚠ Retired by ceramics re-plan R1: a
 *     food's parts are `CompositionMixin.makeup` now (below), and the
 *     LABEL still shows them — it is derived (`NutritionLabel`), not this
 *     panel's raw field.
 *   - `ThermalDoseMixin` ×4 — how cooked a thing is, plus the gauge's
 *     clock stamps. The dose is already read out as a **band** on
 *     `look`; a panel showing the same fact is not a leak.
 *   - `Recipe.maxHeatK` — tagged `spoiler: 1, spoilerName: 0`, matching
 *     its siblings `requiresHeatK` and `holdS`. ⭐ The split is the
 *     point: *that a working has a ceiling* is public, and *what the
 *     number is* is recipe knowledge you earn.
 *
 * **The pump (11 fields).** Every one level 0 except one:
 *
 *   - `PumpMechanism.pulls` — tagged `spoiler: 1, spoilerName: 0`. It is
 *     the single fact the suction ceiling follows from, and AC 2 says a
 *     player can find NO explanation anywhere for the depth a suction pump
 *     stops at. The mechanism's `description` already says *it draws* in
 *     the words a looker would use; the boolean is the model's statement
 *     of the law's input, and it collapses by default.
 *   - `PumpMechanism.name` / `.description`, `PumpingMixin.mechanism`
 *     (a path) / `.liftM` / `.throughputLps` / `.strokeS` / `.runStamp` —
 *     the build of a machine you can stand at and work; `liftM` is the
 *     PUMP's own push, not the atmospheric ceiling (that is computed from
 *     the place and stored nowhere).
 *   - `Well.depthM` / `.standing` — how far down the water is, and what
 *     it is: the pump's own refusal says the depth, and a dropped stone
 *     would. `WaterFixture.suppliedBy` — which main a tap is on, which
 *     `analyze water` at the tap prints anyway.
 *
 * **Fishing (3 fields).** All level 0:
 *
 *   - `Species.habitat` — what a species needs of a water and where in
 *     its food web it sits. ⭐ This is the natural history a player is
 *     MEANT to learn: the whole pedagogy claim of the fishery is that
 *     where a fish is found is derivable from what it needs, and the
 *     in-game read prints the limiter in words (*too warm for trout*)
 *     and never a number. A panel printing the tolerances is the field
 *     guide the angler is supposed to have read. `fightRating` rides
 *     inside it and is not a weakness — it is what a hooked one does.
 *   - `BondedMixin.homeEarnedDay` — a clock, beside its siblings
 *     `homeCandidateDays` and `homeCandidateLastDay`, all level 0: when
 *     an animal's home last moved is not a secret about the species.
 *   - `ToolMixin.epoch` — which era an instrument is from (forestry's
 *     hunk, pasted verbatim here so the two branches meet on it). A
 *     stamp you can read off the tool by looking at it.
 *
 * **Placement (7 fields).** Every one level 0, and for this family the
 * answer is stronger than *not a spoiler* — they are the TEACHING
 * surface, and hiding them would break the thing the build exists for.
 *
 *   - `Placement.prepositions` is literally **the word a player
 *     types**; `Placement.heading` is what a listing prints above the
 *     things hanging from a hook; `Placement.name`, `.prose` and
 *     `.encloses` are the rest of the member's public claim about
 *     itself. The build's central promise is that somebody who has
 *     learned `on` needs no explanation for `from` — which they learn
 *     by reading. A spoilered vocabulary would make a way of sitting
 *     unlearnable.
 *   - `PlacingMixin.placements` — which ways of sitting THIS host
 *     offers. The composition panel already tells a player that a thing
 *     is `Placing`; refusing to say whether it takes `on` or `from`
 *     would be the misrepresentation the panel exists to avoid.
 *   - `CoolboxMixin.insulationR` — how well the box's walls keep. The
 *     same class as density and hardness (named above as not
 *     spoilers): a property of the thing, readable by handling it, and
 *     telling a good icebox from a bad one is the point of owning one.
 *
 * **Energy (3 fields).** All level 0, and the answer is that every one
 * is PUBLIC INFRASTRUCTURE a person reads off the world or the record:
 *
 *   - `ParcelRecord.feeder` / `ParcelRecord.powerBand` — which grid node
 *     meters a parcel and what electric posture it holds (off-grid /
 *     domestic / commercial / industrial). This is the opposite of a
 *     secret: `analyze grid` prints both to anyone standing in the
 *     premises, and the whole epoch read (electric vs oil-lit) is built
 *     to be derivable, never hidden. A line reaching your ground is a
 *     thing you can see.
 *   - `Locality._lightingSourceLabel` — the plain-words label for where a
 *     town's street lighting comes from (*fed from the town's oil store*,
 *     *drawn from the grid*). It exists to be shown; it is the civic
 *     fact the derived-epoch read is about.
 *
 * **The NamedMixin unification (−2 fields).** The energy build's review also
 * folded `Government` and `Brand` onto `NamedMixin` (the one proper-name
 * surface), so `Government.displayName` and `Brand.name` left the snapshot:
 * the name is `NamedMixin.name` now, already tracked here via the other
 * composers. Both were level 0; nothing is newly surfaced, two lines are
 * simply gone.
 *
 * **Whiskey styles (6 fields).** ⭐ One of the six is a spoiler, and the
 * question this file asks is what caught it.
 *
 *   - ⭐⭐ `MaturingMixin.imparts` → **1 (name 0)**. What a cask gives
 *     its contents. The whole cask wave makes a barrel's character
 *     something you learn by **nosing** — competence-banded, in words,
 *     and the nose (`Scent.phrases`) is tested to emit no digit at any
 *     band. A composition panel printing `{vanilla 40, char 120, oak
 *     15}` hands that over for free AND as numbers, which is precisely
 *     what the no-gauge reading rules keep out of the player-facing
 *     read. `spoilerName: 0` because *that a cask gives its contents
 *     something* is open knowledge — a cooper would say so — and only
 *     the figures are trade knowledge. Its sibling `Recipe.imparts`
 *     arrived already at 1 (name 0) from that file's own convention,
 *     which is the consistency argument as well as the right answer.
 *   - `MaturingMixin.impartedFraction` → 0. Runtime bookkeeping: how
 *     much of `imparts` has already landed, kept so a
 *     reconcile-on-read gauge is idempotent. It carries no information
 *     the figures do not, and without the figures it says nothing.
 *   - `MaturingMixin.batchDays` → 0, and **deliberately**: this is the
 *     age statement, and the build's whole point is that a bottle CAN
 *     tell you how long it sat (at `proficient`, in words). Tagging the
 *     field a spoiler would be hiding what the feature exists to say.
 *   - `MaturationProfile.productAtFraction` → 0. A process timing
 *     number, exactly like the `ratePerDay` / `turnDays` / `killK`
 *     family beside it, none of which is tagged. It says the earliest a
 *     product exists; what makes bottling early a bad idea is the
 *     GRADE, which is openly readable and is the real control.
 *   - `ComminutingMixin.products` → 0. What a mill makes from each feed.
 *     Public by nature — a miller's sign says it — and the 13
 *     `ComminutingMixin` fields already here are all level 0.
 *
 * ⚠ Reviewing the diff was the control, not a formality: five of the six
 * are honestly mundane and the sixth is the one field in the build that
 * would have leaked a perception the game charges competence for.
 *
 * **The location-graph build (+14 fields).** All level 0, and the
 * question was asked of each:
 *
 * - **`PlaceNode` (11)** — `identity` · `template` · `zone` · `address`
 *   · `coords` · `edges` · `crossesZone` · `published` · `origin` ·
 *   `travel` · `generation`. ⚠ These ARE the world's shape, and the
 *   build's hardest rule is that the graph must never reach a client.
 *   So the honest answer needs saying rather than assuming: a reveal
 *   level is **not** what confines it, and marking them `spoiler: 3`
 *   would be exactly the reflexive tagging this file's header warns
 *   against — a level on a record no wiki page can name does nothing.
 *   `PlaceNode` is a `Document` record, nothing composes it, and **no
 *   wiki subject is one**, so the panel has no route to these fields at
 *   all. The graph's confinement is STRUCTURAL: a player's knowledge is
 *   a separate `map` document and nothing joins the two. Level 0 is
 *   correct and inert. ⭐ If a wiki subject ever becomes a place-node,
 *   this entry is the thing to come back and re-read — that would be a
 *   new route, and the answer would change.
 * - **`Tombstone` (2)** — `extent` · `takenDownBy`. The opposite of a
 *   spoiler: both are printed in the marker's own description, because
 *   the whole point of a tombstone is telling somebody what used to be
 *   here and who to ask about it.
 * - **`ParcelRecord.published` (1)** — not a spoiler. The world already
 *   says it out loud: every exit into unpublished ground refuses with a
 *   reason naming the place. A flag whose state is announced at the
 *   door is not hidden knowledge.
 *
 * **Ceramics (+54 fields, −1).** ⭐ Eight are spoilers, every one a
 * MEASURED property of matter, the boiling-point precedent:
 *   - `Material.heatTransitions` (now `kinetics`) · `vaporizesAboveK`
 *     · `thermalExpansion` · `ph` · `solubility` · `chillsTo`: what
 *     a kiln, a crazed glaze, a chill mold or a saturated pan teaches
 *     you;
 *   - `Material.leaches` and `filteredTo`, the two whose spoiler IS the
 *     lesson: the lead in a glaze nobody tells you about, and that a
 *     filter cleans fouled water but not tainted.
 *
 *   Everything else is level 0, because it is printed or felt:
 *   - the green ware's state (`GreenwareMixin.*`, `greenBurstBy` included,
 *     which the look line names);
 *   - a form's numbers (`Form.*`, shown in the throw);
 *   - a mold's cavity and its pour (`MoldMixin.*`), the press's turns
 *     (`ScrewPress.*`), coats and flaws (`FacedMixin.*`,
 *     `TangibleMixin.*`);
 *   - the bookkeeping clocks (`ThermalMixin.heatWork`, now
 *     `kineticRecord`, etc.);
 *   - `Door.closesBehind`, which you see the door do.
 *
 *   `Material.crosslinking` folded into `heatTransitions` (one rule fires
 *   everything).
 *
 * **Kinetics (2026-10-28, −4).** `Material.heatTransitions` folded into
 * `Material.kinetics`, which takes its spoiler level (1, name 0): the
 * merged rows carry every fired material's temperatures, measured facts a
 * kiln teaches. `KineticMixin.*` (3) retired into the thermal record,
 * `ThermalMixin.kineticRecord` (level 0, bookkeeping).
 *
 *   ⚠ The scan files a field under the nearest `const` above
 *   `fieldMeta`, and two ceramics methods declared locals there: every
 *   Material field read `a.*` until `chilledIn` and `castShrinkage` lost
 *   them.

 */

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';

const MUD_ROOT = fileURLToPath(new URL('..', import.meta.url));

/** Every `.ts` file under `dir`, recursively, tests excluded. */
function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === '__tests__' || entry === 'node_modules') continue;
      sourceFiles(full, out);
      continue;
    }
    if (entry.endsWith('.ts') && !entry.endsWith('.d.ts')) out.push(full);
  }
  return out;
}

/**
 * Blank out comments and leave everything else where it was — every
 * comment character becomes a space, so byte offsets (and therefore
 * `braceBody`) stay valid.
 *
 * ⚠ Not cosmetic. The owner label comes from "the nearest `class` or
 * `const` above", matched by regex against raw source, and
 * `Material.ts` contains the ordinary English phrase *"See class
 * header for…"* in a doc comment — so every material field was filed
 * under `header.density`, `header.toxicity`, naming nothing. The
 * reviewer's question is *is `Material.density` a spoiler*, and a
 * label that answers "header" cannot be reviewed.
 *
 * It also stops a commented-OUT `static fieldMeta` being harvested as
 * though it were live.
 */
function blankComments(src: string): string {
  const out = src.split('');
  type Mode = 'code' | 'line' | 'block' | "'" | '"' | '`';
  let mode: Mode = 'code';
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    const d = src[i + 1];
    if (mode === 'code') {
      if (c === '/' && d === '/') {
        out[i] = ' ';
        out[i + 1] = ' ';
        mode = 'line';
        i += 2;
        continue;
      }
      if (c === '/' && d === '*') {
        out[i] = ' ';
        out[i + 1] = ' ';
        mode = 'block';
        i += 2;
        continue;
      }
      if (c === "'" || c === '"' || c === '`') mode = c;
      i += 1;
      continue;
    }
    if (mode === 'line') {
      if (c === '\n') mode = 'code';
      else out[i] = ' ';
      i += 1;
      continue;
    }
    if (mode === 'block') {
      if (c === '*' && d === '/') {
        out[i] = ' ';
        out[i + 1] = ' ';
        mode = 'code';
        i += 2;
        continue;
      }
      if (c !== '\n') out[i] = ' ';
      i += 1;
      continue;
    }
    // Inside a string: only the matching quote (unescaped) ends it.
    if (c === '\\') {
      i += 2;
      continue;
    }
    if (c === mode) mode = 'code';
    i += 1;
  }
  return out.join('');
}

/**
 * Harvest `static fieldMeta = { … }` declarations by source scan.
 *
 * A source scan rather than runtime introspection, on purpose: the
 * panel can surface a field on ANY class a template names, and
 * enumerating those at runtime would mean importing the whole world —
 * which is slow, order-dependent, and would quietly miss a class whose
 * import happened to fail. The text is the truth about what is
 * declared, and what is declared is what the panel reads.
 *
 * Returns `owner.field → level`, level 0 for anything untagged.
 */
function harvestFieldLevels(): Record<string, string> {
  const levels: Record<string, string> = {};
  // A `class` anywhere (a mixin factory's class is indented), a `const`
  // only at the top level — a method's local (`const atWaist = …` above a
  // fieldMeta) is not an owner.
  const CLASS_RE = /\bclass\s+(\w+)|^(?:export\s+)?const\s+(\w+)/gm;
  const META_RE = /static\s+fieldMeta\s*:?[^=]*=\s*\{/g;

  for (const file of sourceFiles(MUD_ROOT)) {
    const src = blankComments(readFileSync(file, 'utf8'));
    META_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = META_RE.exec(src)) !== null) {
      // The owner is the nearest class/const declaration above.
      const before = src.slice(0, m.index);
      CLASS_RE.lastIndex = 0;
      let owner = '(anonymous)';
      let c: RegExpExecArray | null;
      while ((c = CLASS_RE.exec(before)) !== null) owner = (c[1] ?? c[2])!;

      const body = braceBody(src, m.index + m[0].length - 1);
      for (const [field, level] of entriesOf(body)) {
        levels[`${owner}.${field}`] = level;
      }
    }
  }
  return levels;
}

/** The text between a `{` at `open` and its matching `}`. */
function braceBody(src: string, open: number): string {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return src.slice(open + 1, i);
    }
  }
  return '';
}

/** `field: { … spoiler: N … }` pairs inside one fieldMeta body. */
function entriesOf(body: string): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  const ENTRY = /(\w+)\s*:\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = ENTRY.exec(body)) !== null) {
    const inner = braceBody(body, m.index + m[0].length - 1);
    // Only a TOP-LEVEL entry is a field; a nested object is not.
    if (/^\s*\w+\s*:\s*\{/.test(inner) && !/persistent|spoiler|ref\s*:/.test(inner)) {
      continue;
    }
    const spoiler = /\bspoiler\s*:\s*(\d)/.exec(inner);
    const level = spoiler ? Number(spoiler[1]) : 0;
    // ⚠ The NAME's level is audited too. A field can now reveal its
    // existence at a lower level than its value (`spoilerName`), which
    // is deliberate for schema-vs-measurement — and is exactly the
    // kind of quiet loosening this file exists to put in front of a
    // reviewer. Rendered only when it DIFFERS, so splitting a field
    // shows as a diff while every unsplit field's line stays put.
    const named = /\bspoilerName\s*:\s*(\d)/.exec(inner);
    const nameLevel = named ? Math.min(Number(named[1]), level) : level;
    out.push([m[1]!, nameLevel === level ? `${level}` : `${level} (name ${nameLevel})`]);
  }
  return out;
}

describe('⭐ the composition panel’s surfaceable fields (28)', () => {
  const levels = harvestFieldLevels();

  it('harvests a non-trivial corpus — the audit is actually looking', () => {
    // A scan that silently found nothing would pass every assertion
    // below while auditing nothing at all.
    expect(Object.keys(levels).length).toBeGreaterThan(200);
  });

  it('SNAPSHOT: every declared field, with its reveal level', () => {
    // ⚠ A diff here is a REVIEW ITEM, not a breakage. For each new
    // line, answer: is this a spoiler? If yes, add `spoiler: <n>` to
    // its fieldMeta entry. If no, update the snapshot. Skipping the
    // question is the one way this stops working.
    const lines = Object.keys(levels)
      .sort()
      .map((key) => `${key} = ${levels[key]}`);
    expect(lines.join('\n')).toMatchSnapshot();
  });

  it('SNAPSHOT: the fields deliberately declared as spoilers', () => {
    // The short list, kept separately because it is the one a reviewer
    // can actually read — and because it going EMPTY is a signal in
    // itself (somebody dropped a tag).
    const tagged = Object.keys(levels)
      .filter((k) => !(levels[k] ?? '0').startsWith('0'))
      .sort()
      .map((k) => `${k} = ${levels[k]}`);
    expect(tagged.join('\n')).toMatchSnapshot();
  });

  it('every declared level is inside the 0–3 vocabulary', () => {
    for (const [key, level] of Object.entries(levels)) {
      for (const n of level.match(/\d/g) ?? []) {
        expect(Number(n), `${key} declares an out-of-range level`).toBeGreaterThanOrEqual(0);
        expect(Number(n), `${key} declares an out-of-range level`).toBeLessThanOrEqual(3);
      }
    }
  });

  it('⚠ a name level never exceeds its value level', () => {
    // A name more secret than the thing it names is incoherent — it
    // renders as a value in a row with no label. `ofFieldName` clamps
    // it; this asserts nothing in the corpus relies on the clamp.
    for (const [key, level] of Object.entries(levels)) {
      const m = /^(\d) \(name (\d)\)$/.exec(level);
      if (!m) continue;
      expect(Number(m[2]), `${key} names above its value`).toBeLessThan(
        Number(m[1]),
      );
    }
  });
});
