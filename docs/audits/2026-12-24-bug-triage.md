# Sweep-2 bug triage — open issues vs build/sweep-2 (= origin/master b69ba52e2a), 2026-12-24

152 open issues; 36 labeled `soak` skipped (listed at the bottom), except #376 (soak+sweep-1, names the field-population drive). 117 classified.
Paths relative to packages/server/src/mud unless stated.

## IN (cause is in code the build rewrites)
| # | title | reason (file:line) | size |
|---|---|---|---|
| 383 | Sweep: gate workarounds — answers kept by events | The build's seed. Sites verified still on master: CompactLogic.ts:751 committeeMembersOf, CourtLogic.ts:484 courtDayMoved, CraftingLogic.ts:5549 recipeTaking, PartyLogic.ts:627 musterImpl, ParcelLogic.ts:133 parcelsOnWaterSource, PressLogic.ts:691 holdsAnyPublishingPosition, EmploymentLogic.ts:3932 tellAuthorities, BankingLogic.ts:370-382 branchOf | (the build) |
| 303 | CRITICAL: character select waits 29–57 s after restart | PlayerLogic.ts:606 loadAvatarsForUser → :676/:696 materializeAvatar awaits the whole place before the roster frame; sign-in is in scope | (the build) |
| 265 | ManagedGroupProvider listener throws (Contacts.ts reading 'catch') | Symptom patched by 0d3f4b8665 (lib/social/Contacts.ts:384-397, `_groupsClosed`), but `_groupsClosed` is set by Contacts' onDestruct, which never runs for a player: lib/character/Avatar.ts:2017-2043 onDestruct has no `super.onDestruct()` — the destruct-chaining fix | S |
| 286 | Sweep: move the @internal lib statics home | Build moves ThermalDose, CombatNarration, ContractRecord, AccountBalance, Freshness, ArchiveEvent, HeadSeed — partial; issue stays open | (the build) |
| 285 | HOTFIX lint:lib-statics counts @internal | Requirements: gate still never counts the tag; build makes it count | (the build) |

## ALREADY FIXED on master (close, citing the commit)
| # | title | evidence | note |
|---|---|---|---|
| 264 | teachKept reads isAgent of undefined | platform/idea/api/ChattelLogic.ts:258 `at == null` — 0e44b82bc5 | sibling guard: handsTitle ChattelLogic.ts:334-336 tests `to !== null` only (undefined passes) → IN, XS |
| 247 | Provenance keys author on getTemplatePath() | ProvenanceLogic.ts:43-48 uses getIdentityPath + `instanceof Stuff` — 1f2aad3e66 | close |
| 215 | hiring wire step 15 reads integer balance | packages/wire/tests/hiring.dirty.wire.test.ts:755-759 decimal regex → hundredths — 07559ec093 | close |
| 195 | hiring: two simultaneous filings both pass | EmploymentLogic.ts:3832 re-check+write share the org's turn — d503f76d87; unit test hiring-apply.test.ts:539, drive paths.dirty step 15 | close |
| 221 | `job post watch … for … for` never binds | cmd/work/JobPostController.ts:2 reward = after LAST `for` — f55a602148; test work-verbs.test.ts:716 | close |
| 281 | Boot never drops undeclared indexes | backend/PersistenceManager.ts:1872, backend/AppBootstrap.ts:133 — 415a008f92 | close |
| 342 | CMS listTree hashes every file; form=yaml ignored | CmsLogic.ts:895-898 no per-file version (415a008f92); CmsLogic.ts:373-377 refuseRowFormOff | close |

## DRIVE (a drive this build must run green)
| # | title | reason | size |
|---|---|---|---|
| 371 | organism-sleep.dirty steps 8, 11, 17 red on master | Build runs organism-sleep. 11 = NPC.returnFromFending/_fendingFrom; 17 = drive never waters the horse (test); 8 = drowsy porter | M |
| 379 | floor.dirty 7 reds; sleep step 17; Hollow Mere hang | floor.dirty 8,9,14–18 (staged labor standing = 1/100, cascades; step 18 `bill N` timeout); sleep.dirty 17 = real-time 15 s drop grace vs loaded box (PlayerMixin's drop grace — fix in test or grace). Hollow Mere/underwater/base-class-narrowing parts OUT | M |
| 376 | field-population: watered wheat dies by day 6 | Field-population drive; steps 7/10 in husbandry/soil (Growing, Soil move this build); step 11 = no brain across jumps (D15, OUT) | M |
| 161 | Wire drives red: MQL `here` empty; pets steps … | pets.wire: lane cat pitch dark, `offer cat` "Offer what?" (old, bb43d6cd0; pets-offer since reworked — re-run to confirm). Rest (harbors, zone-instancing, cold-storage) OUT | S? |

## ADJACENT (same files/subsystem — small extra while there)
| # | title | reason (file:line) | size |
|---|---|---|---|
| 392 | Dismissed hand stays at station; house card re-deals every tick | EmploymentLogic.ts:2904 issueHouseCardImpl fires BEFORE the TERMINAL check at :2911 — the roster tick over all businesses (allBusinessesImpl :1025, a findByMixin scan) is in scope; also employeesOf memo never removes (requirements) | S |
| 389 | Bartenders come on shift exhausted | Off-stage sleep is Character.ts:362 onReturnedToStory/sleepOffStage; sleep moves out of Vitals (lib/vitals/Vitals.ts, 126 sleep refs); organism-sleep/sleep drives | M |
| 319 | Floor: late ranked vote weighed by roll at late read | VoteLogic.rankedCountOf readRoll; build replaces the roll's all-accounts walk with a roll record kept by the ledger post — history at closesAtS could ride it | M–L |
| 158 | Re-login on one boot 500s: admitWhile denied | lib/creature/Creature.ts:849-855 gate vs PersistableLogic.ts:1087/1116 nested owner frame; the reconnect/sign-out/retire path moves into PlayerMixin. Unverified still reproduces | M |
| 48 | Guest logout spills outfit/implant | Players fixed (lib/spatial/Container.ts:910-919 dormant); guests still spill by design comment (:917-918) — Avatar.ts:2061-2065 guest reap is in the drop path moving to PlayerMixin | S |
| 64 | onEnvelope() on destroyed Stuff at Avatar.enter | Avatar.ts:1148 enter — arrival moves to PlayerMixin/HasInteractive | S (investigate) |
| 131 | First command after entering can be dropped | Login→Avatar handoff; HasInteractive absorbs Login's duplicate message handling | M |
| 68 | Reconnect sat on "Connecting…" >20 s | Likely the #303 materialize wait (unmeasured) — verify after #303 | S |
| 373 | test-login 500s on a MintedZone refusal | Login part: arrival should stand the body up and report the bad row via diagnostics (PlayerMixin arrival); content half OUT | S |
| 190 | wire harness Session.signOut() | No harness helper (packages/wire/src has none); sleep.dirty/hiring.dirty carry local ones; the build runs both drives and owns sign-out | S |
| 156 | Bonded.canEvict returns boolean not VetoResult | lib/husbandry/Bonded.ts:923 vs ParcelRegistry.ts:86/Party.ts:114 VetoResult; residency eviction + pets in scope | S |
| 314 / 345 / 363 | Negative thermal clock stamp on restore/clone of cash-and-carry | Setter lib/thermal/Thermal.ts:883-884 asserts ≥0; suspects Character.ts:433/445 shiftHeldClocks(gapS - night) and Avatar `_leftAtS - now` (sign-out hold → PlayerMixin); Thermal is being split. Cause unproven; restarts in floor/organism-sleep drives can hit it | M |
| 305 | eternal-city restart flaky (pitch dark) | Grid part fixed 9de77834fc; remainder = lamps a restored body's room doesn't stand up (#303's restore) + Locality street lighting moving | M |
| 217 | Vessel on a hob doesn't warm the solid inside | Thermal phase/kinetics and Burner worked flame move this build | M |
| 384 | lib substrate instanceof concrete platform classes | Employed.ts:613/654, NPC.ts:645, Soilable/Hygiene → Location; employment and Creature files touched | S–M |
| 380 | lint: census Public-gated Api statics | Build adds gates by census-then-ratchet anyway | S |
| 191 | Exchange audit follow-ups | Only the "stale works reference" item: lib/augmentation/HasLine.ts:277 getWorks caches the Exchange, never re-found — same class as the never-invalidated caches. Rest OUT | S |

## OUT (78)
394, 393, 235 (stale e2e chargen click), 391, 390, 388, 382, 374, 372, 369 (sweep-1 tracker), 355, 350, 344, 343, 341, 340, 339, 318, 310, 309, 308, 306, 302, 295, 290, 289, 288, 287, 283, 266, 263, 261, 260, 255, 254, 230, 228, 227, 226, 224, 223, 222, 220, 219, 216, 207, 206, 201, 200, 184, 181, 176, 165, 160, 157, 148, 142, 141, 127, 108, 107, 99, 98, 87, 86, 82, 73, 65, 62, 61, 60, 58 (home default fixed 415a008f92, Workspace.ts:355; short-handle half is design), 56, 47, 46, 44, 378, 377
Notes: 343/288/295 = fends outranks work (NPC brain, not in scope); 157 Persistable.reseedCast (lib/persistence/Persistable.ts:476) skips object-form cast — not touched; 302 recall quote retraction ≠ recall fallback scan.

## Skipped (soak-labeled, 36)
387, 386, 385, 381, 370 (paths soak), 368, 362, 356, 338, 335, 329, 328, 327, 324, 323, 320, 299, 298, 297, 294, 293, 291, 259, 252, 250 (organism-sleep keeper exhausted — maybe same as #389), 243, 240 (sleep soak), 238, 237, 236, 229, 211 (field-population memory growth), 188, 180, 179; #376 classified above.
