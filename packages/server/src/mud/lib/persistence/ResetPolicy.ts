/*
 * ⚠ GENERATED FILE — DO NOT EDIT.
 *
 * Emitted by `pnpm gen:schema` from the authored schema docs in
 * `packages/server/src/schema/`. Edit the YAML doc for the collection
 * you mean, then re-run the generator; `pnpm lint:schema` fails if this
 * file and the docs disagree.
 */

/**
 * ResetPolicy — what survives the night.
 *
 * The one concept this module defines: a **total** disposition for every
 * collection the world persists into, consulted by the nightly reset job.
 * Totality is the whole design: `Record<Collections, …>` makes a new
 * collection without a decision a COMPILE error, exactly as
 * `COLLECTION_POLICIES` does for the sandbox. A destructive job whose
 * coverage is a hand-maintained list is a job that quietly stops covering
 * things.
 *
 * ## ⚠⚠ The survivors list is short on purpose
 *
 * Decided by the user, 2026-08-14: the reset removes all **player state**
 * except `documents` rows carrying a declared kind — the press releases
 * the front door's press room displays, and the pack-installed world
 * content beside them. Accounts included.
 *
 * ## ⚠ Seeded world content is not player state
 *
 * The seeder and the content-pack installer are **insert-only and run at
 * boot**. The job does not restart the process, so anything they populate
 * is `keep`: wiping it would empty the world until somebody rebooted, and
 * *a wipe that empties the world is a wipe that broke the game*. This is
 * the one place "wipe everything", read literally, is wrong — which is
 * why every `keep` states its reason, now in its collection's schema doc
 * and repeated here as the `because` the job itself carries.
 *
 * ⚠ The knowing cost: CMS-authored templates live in `content` beside
 * the seeds and therefore survive too. There is no discriminator that
 * separates them (`sourcePack` marks pack rows, not authored ones), and
 * the alternative — an empty world every morning — is worse. Recorded so
 * it is a decision rather than a surprise.
 */

import { Collections } from './Collections';

/**
 * What the reset does to one collection.
 *
 * `because` is required on anything that is not a plain wipe. A survivor
 * without a stated reason is how a survivors list grows.
 */
export type ResetDisposition =
  | { readonly verb: 'wipe' }
  | { readonly verb: 'keep'; readonly because: string }
  | {
      readonly verb: 'wipe-except';
      /** The rows that survive, as a Mongo equality filter. */
      readonly keep: Readonly<Record<string, unknown>>;
      readonly because: string;
    };

/**
 * The total table. Every collection, every night — from each schema doc's
 * `reset:` field.
 */
export const RESET_DISPOSITIONS: Readonly<
  Record<Collections, ResetDisposition>
> = {
  [Collections.AccountAddresses]: {
    verb: 'keep',
    because:
      'a network ban outlives the day; wiping the addresses would quietly ' +
      'lift every one of them',
  },
  [Collections.AccountLinks]: { verb: 'wipe' },
  [Collections.AccountabilityEvents]: { verb: 'wipe' },
  [Collections.AppSettings]: {
    verb: 'keep',
    because:
      '⚠⚠ the job reads its own arming and its own reset POLICY from ' +
      'here; wiping it would disarm the job and silently retract the ' +
      'front door\'s notice on the first run',
  },
  [Collections.ArchiveEvents]: {
    verb: 'keep',
    because:
      'the archive\'s own log; a wipe that erased it would erase the ' +
      'evidence the archive exists to give, and the archive and the wipe ' +
      'never touch each other',
  },
  [Collections.AuthoringEvents]: { verb: 'wipe' },
  [Collections.Ballots]: {
    verb: 'wipe-except',
    keep: {
      wipedWithAccounts: null
    },
    because:
      'a nightly reset must never lose the ballots of a poll or a jury ' +
      'still open — an advisory jury may stay open for days, and its ' +
      'ballots are counted only when it ends — nor a closed one\'s kept ' +
      'ballots, which a recount reads. A ballot on a legislature\'s vote ' +
      'carries `wipedWithAccounts` and goes with the accounts it was cast ' +
      'by (floor G18, D32)',
  },
  [Collections.BankAccounts]: { verb: 'wipe' },
  [Collections.BankLedger]: { verb: 'wipe' },
  [Collections.BankSupply]: { verb: 'wipe' },
  [Collections.Beliefs]: { verb: 'wipe' },
  [Collections.Blueprints]: { verb: 'wipe' },
  [Collections.Chattel]: { verb: 'wipe' },
  [Collections.ChattelEvents]: { verb: 'wipe' },
  [Collections.Chronicles]: { verb: 'wipe' },
  [Collections.Content]: {
    verb: 'keep',
    because: 'the world itself; the seeder is insert-only and runs at boot',
  },
  [Collections.ContractEvents]: { verb: 'wipe' },
  [Collections.Contracts]: { verb: 'wipe' },
  [Collections.CourtCases]: {
    verb: 'keep',
    because:
      'a nightly reset must never lose a case, a plea, a statement, a ' +
      'verdict or a lapse; the record is the realm\'s, not the day\'s',
  },
  [Collections.DescriptorBanks]: {
    verb: 'keep',
    because: 'pack-installed unidentified-appearance pools',
  },
  [Collections.Diagnostics]: { verb: 'wipe' },
  [Collections.DispositionEvents]: { verb: 'wipe' },
  [Collections.Documents]: {
    verb: 'wipe-except',
    keep: {
      'data.wipedWithAccounts': null
    },
    because:
      'every row is of a DECLARED document kind — an undeclared kind is ' +
      'refused at the write (naming overhaul A1) — so the collection is ' +
      'kept: pack-installed reference documents (emotes, recipes, command ' +
      'views…), published press releases (the front door reads them ' +
      'without an account), the filed records (herds, water rights, bills ' +
      'of lading, receipts, rate cards, maps) — a record of something ' +
      'that happened, which nothing may erase because a night went by — ' +
      'and every subject (Help, a law\'s, a player\'s). Except a document ' +
      'marked `data.wipedWithAccounts`: the legislature\'s papers (a bill, ' +
      'an election, a bill\'s subject) go with the accounts whose standing ' +
      'weighed them (floor G18, D32).',
  },
  [Collections.ForumEntries]: { verb: 'wipe' },
  [Collections.ForumEvents]: { verb: 'wipe' },
  [Collections.ForumVotes]: { verb: 'wipe' },
  [Collections.Groups]: { verb: 'wipe' },
  [Collections.Hires]: {
    verb: 'keep',
    because:
      'a nightly reset must never lose an application, an outcome, a ' +
      'decline\'s note or the record of who was appointed; the record is ' +
      'the realm\'s, not the day\'s',
  },
  [Collections.HolderSnapshots]: { verb: 'wipe' },
  [Collections.LaborEvents]: {
    verb: 'keep',
    because:
      'the raw facts draw is recomputed from must outlive the night ' +
      '(standing plan D8): a week\'s close reads the whole week, and any ' +
      'later meter reads every week',
  },
  [Collections.LocationGraph]: {
    verb: 'keep',
    because:
      'Derived and rebuilt at boot — but the nightly job does NOT restart ' +
      'the process (see docs/subsystems/record-layer.md), so a wipe would ' +
      'leave every lint, publish gate and board read blind until the next ' +
      'boot rather than for a moment. ⭐ "Derived" is an argument for ' +
      'being droppable, not for being dropped nightly: there is nothing ' +
      'to gain and a window of blindness to lose.',
  },
  [Collections.MediaAssets]: {
    verb: 'keep',
    because:
      'generated illustration provenance — written by an offline CLI, not ' +
      'reachable from play, and expensive to regenerate',
  },
  [Collections.ModerationEvents]: {
    verb: 'keep',
    because:
      'a nightly reset must never lift a ban, unmute anyone or lose a ' +
      'report or a court\'s entry; the record is the realm\'s, not the ' +
      'day\'s',
  },
  [Collections.OfficeHolders]: { verb: 'wipe' },
  [Collections.PackInstalls]: {
    verb: 'keep',
    because:
      'the pack installer’s ledger — the baselines the next boot’s ' +
      'three-way reconcile compares against; wiping it would re-run the ' +
      'one-time adoption and silently overwrite operator divergence',
  },
  [Collections.ParcelEvents]: { verb: 'wipe' },
  [Collections.Parcels]: { verb: 'wipe' },
  [Collections.Parties]: { verb: 'wipe' },
  [Collections.PlayerFrames]: { verb: 'wipe' },
  [Collections.Renown]: { verb: 'wipe' },
  [Collections.RenownEvents]: { verb: 'wipe' },
  [Collections.Sessions]: { verb: 'wipe' },
  [Collections.StandingLedger]: {
    verb: 'keep',
    because:
      'real-money and award record: a gift is kept forever and votes now ' +
      '(the alpha terms), so the nightly wipe and the ledger never touch',
  },
  [Collections.Transcripts]: { verb: 'wipe' },
  [Collections.UpdateEvents]: {
    verb: 'keep',
    because:
      'the box\'s own history; a wipe that erased it would read the next ' +
      'boot as a crash and lose the week\'s reboot count',
  },
  [Collections.Users]: { verb: 'wipe' },
  [Collections.Votes]: {
    verb: 'wipe-except',
    keep: {
      wipedWithAccounts: null
    },
    because:
      'a nightly reset must never lose a poll or a jury, its ballots or ' +
      'its totals — a jury\'s advice stands beside a verdict; the record ' +
      'is the realm\'s, not the day\'s. A legislature\'s vote (a bill\'s, an ' +
      'election\'s) carries `wipedWithAccounts` and goes with the accounts ' +
      'whose standing weighed it (floor G18, D32)',
  },
  [Collections.Wiki]: { verb: 'wipe' },
  [Collections.WikiRevisions]: { verb: 'wipe' },
  [Collections.WorldState]: {
    verb: 'keep',
    because:
      'the world clock. Time is not player state, and a calendar that ' +
      'restarts at zero every morning makes every in-world date a lie',
  },
};
