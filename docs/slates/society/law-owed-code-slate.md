# Law-owed code slate — what the Compact's received law says the code must still do

> **Status: UNBUILT.** Captured 2026-12-10 from the merged legal code (!789, !811): every `state:` note in
> `packages/content/compact-law/content/law/**` and the lounge's house rules where the law states a rule the code
> does not yet keep (73 notes; the code-vs-code findings are issues #227, #228, #254). The law is the record of what
> must be true; this slate is the worklist that makes it true. Each item cites the provision (`<leaf>/<id>`) that
> requires it — a build's `@clause` citations come from here.
> **Left:** everything below. **Size:** several builds; § 1 is the keystone, §§ 2–4 are each a wave.
> ⚠ The master session makes no code changes (owner, 2026-12-10): this slate is for build agents.

## 1. ⭐⭐⭐ The law holds the number — the projection (keystone)

Legal-code-slate § *the law holds the number* and the `law` kind: a law's `parameter` is the record of truth and
settings are its projection. Today nothing reads a law document at all.

- **Project** every `parameter { key, value }` in an installed law into `app_settings` at pack install (332+ keys).
- **`config` refuses a key a law names**; a key with `setBy: the Prime Minister` and a `range` accepts the PM's
  change inside the range only, recorded on the setter's record (treasury-credit-act/2.2).
- **A lint**: every key a law names exists in settings, and every legal key is read from settings, never hardcoded.
- Two constants the law names that are not yet settings: `record.frames.window` (record-act/S.1), the world clock's
  scale (world-clock/1.2).
- **The decorators** (tech-tree-slate § 6b): `@law(...)` / `@clause(...)` citations from code to provisions, inert,
  behind an import gate — the code saying which law it keeps.

## 2. ⭐⭐ Offices, seats and the founder rule

- **The founder is the PM, and nothing else touches the founder** (offices-act/3, /6; court-act/1.1): seat by the
  PM's act, not `requiresFoundingAuthority`; a vacated office's duties rest with its appointing authority, never
  revert to the founder; `CompactApi.inJuryPool` by tenure (`court.juryTenure`, court-act/S.1), not `isFounder`.
- **Archwizards** (access-act/3.3): remove the `ARCHWIZARD_PLAYER_IDS` boot seed; the PM's act to make and unmake an
  archwizard; a record of every making and unmaking (access-act/0.5) — 6.3's lifetime bar depends on it.
- **Office list** (offices-act Schedule): Guild Master and Show Owner leave the Compact's offices (each becomes its
  organization's own head); "Producer House" → **Labor House**.
- **The Constabulary** (constabulary-charter/4, /S.2): drop the row's guild-membership requirement to appoint.
- **The Moderators' Guild** (moderators-guild-charter/0.2, /2, /6): the Guild Master elected by members; removal
  with a recorded reason; dues and the assessment (model-guild-charter/4, /5).
- **Dave's Bar** (#254): authority to the owner; seat-to-seat cover. The bar's subdivision to its owner
  (title-act/S.2).

## 3. ⭐⭐ Moderation, courts and house rules

- **Moderation** (moderation/3.2): only the jury pool changes a sentence; no one changes an act against themselves.
  Private confinement and its limit (moderation/2.9, /S.11).
- **Courts**: reasoned verdicts (court-act/4.2); private courts with the holder's own settings
  (house-rules-act/2.1); the Compact's review of a private act on its four grounds (house-rules-act/2.2); a wizard's
  case and striking code (access-act/6.3).
- **House rules** (house-rules-act/1.3, /0.2): a moderation act may cite a house rule; house rules are public even
  in a home.
- **Writing them in the game**: a house-rules document can only be authored in a pack; nobody who holds a place can
  write or change its rules from inside the game.
- **Telling a guest**: a rule a place keeps (*shoes off at the door*) is on file and in the place's prose if its author
  put it there; nothing says it to somebody coming in (harm-act/1.3's *anyone reads it beforehand*, for house rules).
- **Negligence is not a crime** (harm-act/0.3; owner, 2026-12-27: *"leave the glass for the law build"*): since
  wearables !933 a cut on glass somebody dropped is on the record of harm in their name, unconsented, and the record's
  one rule reads every unconsented harm to a person as a **crime**. The record needs degrees — crime, negligence,
  privilege — and this and the bouncer below are the same gap. Until then a dropped bottle that cuts someone counts as
  the dropper's crime, so it wants settling before alpha.
- **Harm** (harm-act/1.3, /3.6, /0.4): a place declares its rule on violence and anyone reads it beforehand;
  **privilege** — reasonable force to remove one told to leave reads as no crime (today Dave's throw-out is his
  crime); a person reads the harms done to them and by them.

## 4. ⭐ Money, votes, title, estate, access

- **Repossession reduces the debt** by the sale proceeds, surplus to the borrower (treasury-credit-act/4.3).
- **Appropriation needs a law after ratification** (treasury-credit-act/0.1).
- **Votes** (votes-act/0.3, /2.1, /1.2): a vote declares who may cast (any character, or the Compact character
  only); a jury poll checks its electorate; bills (yea/nay) when the floor is built.
- **Standing** (standing-act/1.5, /2.1, /5.1): the capital stake ledger; a vote counts the Compact character's
  standing; a vote that uses conviction.
- **Admission check** (access-act/3.5): the installer grants only the claims an act of admission authorizes.
- **Readers the law requires**: a worker reads what they are owed (commerce-act/0.5); a member reads back their
  named beneficiary (estate-act/0.4).
- **Authorship** (access-act/0.2, /0.4): source writes and CMS saves record their author; `git publish` credits the
  author, not the publisher; a contributor links their repository account.
- **Record** (record-act/4.1): confirm whether a sandbox's lines are kept, and decide.

## 5. The laws of nature the code bends

Tracked as issues; each law states what the code does and cites the issue.

- **#227 — the code disagrees with itself**: three metabolic mass exponents (basal-metabolism, heat-budget,
  room-envelope); mine air vs breathable air (mine-air/1.2); the arcane energy ledger does not balance
  (halloway-equivalence/2.1 and its citers); the material-response fold takes melee units and joules alike
  (material-response/1.1, projectile-energy/1.1).
- **#228 — the code contradicts arcane-science.md**: conjuring creates matter; mana restored from food
  (mana-moves-by-contact/1.3, coupled-recovery/1.5); potency above 1 (tarns-rule/1.2).
- **Smaller**: the lightning strike is still drawn at random, and birth rolls default to a draw (uncertainty/2.2);
  a mineral deposit depletes by multiplier, not subtraction (uncertainty/3.1); the oxygen throttle is always 1
  (coupled-recovery/1.3); alcohol tolerance does not widen the bands (widmark/1.5); `analyze power` uses fixed ρ and
  η (hydraulic-power/1.1).

## 6. Owner decisions the law is waiting on (not code)

- **Reasons a record is kept from its subject** (interpretation-act/5.2): why which characters belong to an account
  is kept closed (interpretation-act/1.3); why a home's screening flag is kept from the member (moderation/5.7).
- **Filling offices after ratification** (offices-act/0.2) — the procedure act, which waits for the floor.

## Cross-refs

- The law: `packages/content/compact-law/content/law/` · the cold reads: `docs/compact/governance/law-cold-reads.md`
- [legal-code-slate](./legal-code-slate.md) · [tech-tree-slate](./tech-tree-slate.md) § 6b (decorators) ·
  [moderation-slate](./moderation-slate.md) § 23 · [courts-slate](./courts-slate.md)
