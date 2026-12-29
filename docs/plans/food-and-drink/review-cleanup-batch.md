# Review: things in the wrong home (owner, 2026-12-28)

The owner reviews from the file list: *why is this mature file changing for a food build?* It is not a scope test (good work that fits a thing's
own design stays); it asks whether the change fits THAT thing. These do not:

1. **Battery.** `lib/supply/Battery.ts` had its private `settled` renamed `chargeThen` because our `Thermal.settled()` took the name. Rename OURS
   to something that says what it does; put Battery back exactly as master has it.
2. **MadeFrom's gate.** `recordMadeBy` was opened to `FromMixin(Mixins.Thermal)`, which is nearly every host, so a frozen drink could keep its
   owner. Close it. The frozen food's title is written by whoever makes it (item 3), through the narrowest caller that is true.
3. **Food in ThermalMixin.** It now imports Freshness, Contamination and BlendLabel; master's imports none. Move out: whether a dish is burnt
   (the look line belongs with what holds or is the food), and everything a frozen food keeps and gives back (`setFoodRecord`, the melt's
   record: recipe, germs, grade, owner). Heat decides WHEN it sets or melts; the food says what it keeps, behind one small call Thermal makes
   without knowing food (the shipped freeze/melt seam, or a hook with a no-op default). ThermalDose reading recipes is master's own: leave it.
4. **Cooking in BulkSlot.** `BulkSlot.stirIn(pinch)` and the `isBuildVessel` test in the *empty* line: every well and fuel tank knows about
   seasoning. The pinch stirs itself in, through setters the slot already has; the cooking pot answers for its own contents.
5. **Hygiene.touchFood** writes germs into a food's record. Hands say what they carry (`handInoculum`, shipped); the food takes it
   (`catchFrom`, which this build already added). Hygiene goes back to master if nothing else in it is ours.
6. **Fields one or two rows use.** `Floor.covering` and `shedsSoil`: a small `CushionedFloor` class (its own `takesSoil`, and what `sit` says),
   and Floor.ts goes back to master. `Midden.takesScraps`: a kitchen bin as its own small class if that is what it is. `StockLine.toAnyone`
   (one waterskin): find the honest shape: a counter that sells to people and its goods, or a line on a shop that already does; the waterskin
   still costs 3 zorkmids on Market Street, at the grocer.
7. **`diet add <food>`: no index and no search** (the owner, 2026-12-28; not negotiable, whatever else it costs). The game reaches content by
   following a reference, never by searching it. `schema/content.yaml`, `Template.findByPathInfix` and MaterialCatalogue go back to exactly what
   master has, and lint:template-scans' allowance for MaterialCatalogue back to 1. Keep the word as typed and compare it with a dish's parts when a
   dish is read. For *There's no food called "florb".* use what is already in memory (the seven kinds, the recipe catalogue's ingredient words,
   resident materials), never a load. If a real food the game has not met yet would be refused, say exactly which and propose the smallest honest
   answer (for instance: any word is taken, and the line goes), and leave the line's fate to the owner.
8. **The `palates` collection goes** (R27): PalateRecord, its schema doc, the generated tables (`pnpm gen:schema`), `hydrationSource` and the
   writes on PalateMixin, its tests, and every doc that names it (metabolism.md, food.md, culture.md: grep). An NPC's learned tastes last until
   a restart; its childhood is seeded again at each mint, so check that a re-seeded childhood does not come back fresher than it should matter.
   Drive step 36's *Tolla's tastes ... as they were* becomes her born, raised and favorite tastes. Persona.raiseIn stays the one reader of culture.
9. **ManaPowered.** Its birth hook now arms the supply line for every host (W19a), which mana lamps never had. It fits the mixin's design; it was
   never tested. Test a lamp wired to a line, in a unit test and once in the world; if it misbehaves, put it back and arm the oven alone.

10. **NPC.ts gets back to near its old size.** Its header says *thin archetype class*. This build grew it from 1,104 lines to 1,398 with one job.
   - A `Patron` mixin (`lib/npc/Patron.ts`: somebody who buys their own food and drink) takes: choosing from a board, ordering, having what came,
     clearing it away, the kept meal, what the house has set out, letting a hot plate stand, and their transient state. `frequents` and `fends`
     ask it. What would I like best of these is the palate's answer; the patron brings the offers and the purse.
   - NPC keeps `wouldTake` and `onMealOver`: a player is asked at a keyboard and an NPC decides, which is what the class is for.
   - Do NOT reorganize the bed, relief, washing or dress code beside it. It has the same trouble and was there before; the owner's deep dive on
     brains will want it. NPC brains' behavior does not change.
   - `clearAway` moves the glass itself and fakes an emote. Use `put` like a player (R29).
11. **Payment cards (R28).** `payOwnWay` and its silent, uncapped `issueCard` go. The gate already in BankingLogic (*the house card works only for
   its holder*, about line 2294) becomes every card's: it pays when the presenter owns the linked account or `buysFor` the house that does; the
   shipped refusal, nothing new persisted (the account knows its owner). A `/stuff/thing/PaymentCard` in an NPC's `props:` is made out to them
   once, as their belongings are first stood up, linked to their own account (opened as payroll opens it when they have none); never by whoever
   holds it later. The house card dealt at hire stays as it ships, and a hand with both pays for lunch with their own: find how a purchase picks
   its card and make that honest, not a switch flipped back afterward. PaymentCard.ts's header and credential.md stop saying a finder can spend it.
   The wallet app, joint or business accounts, `wallet freeze`, the travel card and keys are unchanged: read every caller of the credential arm.
   Rows: the bar staff through their kind row; then list every NPC who earns a wage or visits a shop or bar, with or without a card, for the
   owner, and give one to those whose story says they bank. A diagnostic (`errors`), not code that covers for the author, says when a paid NPC with
   no card and no cash was refused. Tests: a stolen card, a found card, a corpse's card, a card put in a bag and handed back, the house card, the
   owner after a restart.

12. **Hot and cold in words**, on `look` and on the food card, word for word: *It is too hot to eat in a hurry.* and *It has gone cold.* The requirements promise the
   card says it. The food says it about itself (not ThermalMixin: see item 3), and a thing meant to be eaten cold is never told it has gone cold.

13. **A comma splits a list either way** (the owner, 2026-12-28: *"yes split on the comma either way"*). In a list slot (`multiple: true`) `with olives,mushrooms` means the same as `with olives, mushrooms`. In the binder's list split
   (`listAt` in CommandLogic), never in `api/mql/**`, `api/mql.ts`, `api/command-line.ts` or `CommandLineLogic.ts`, which stay identical to master. A comma inside quotes, inside brackets (`me:i:[a,b]`) or escaped stays with its name; one-thing slots are
   unchanged. The same for lists of plain words (`diet add meat,milk`).

14. **Dave covers an empty bar again** (a regression of this build's, found by the soak session, 2026-12-28). `EmploymentLogic.reconcileCover` took ANY on-shift holder of ANY `fulfills` seat for somebody serving; the bar has a second such seat now
   (`cook`), and Stew holds it around the clock, so with every bartender gone a drink was never poured. Cover goes by what the seat fulfills: an unmanned `bartending` seat is uncovered whoever is cooking. Reuse what ships; no new authored field; he is
   not sent to the kitchen when Stew is away.

15. **The hunger and thirst clock** (R30). `Metabolic.reconcileCascade` added seconds to `record.elapsed` and compared it with `LETHAL_SEC`; `Vitals.progressAffliction` added milliseconds to the same field, because both rows say `progression.law: stage`. So
   twenty-one game days without food was half an hour, on master too. One owner for the lethal dwell, in one unit, and the stage still worsens by the row's `intervalMs`. Tests on the SHIPPED rows.
16. **The staff's pie** (R31). Stew leaves a pie for the staff on the kitchen counter once a game day, whoever is in the lounge, by his shipped baking and free. A good one still standing: no second. The lounge first. The staff find it as they already do.

Except where R27-R31 and items 12 to 16 say so, nothing a player reads changes. After it, run the owner's own check and put it in your report: every changed file outside food's own ground, the
quietest first (`git log --since=2026-11-20 <merge-base> -- <file> | count`), one line each: why this file, and what pattern of its own it follows. A file
with no line comes out.
