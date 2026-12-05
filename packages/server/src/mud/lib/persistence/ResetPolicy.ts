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
 * content beside them.
 *
 * ## ⭐⭐ The durable set is never wiped (durable-record, 2026-12-04)
 *
 * A person outlives the night: accounts, their logins, each character's
 * record (reduced to what char-gen chose), the standing ledgers and their
 * caches, who holds each office, the world clock and the Record's own log
 * are `durable` — never wiped in any mode, and copied, encrypted, every
 * night before the reset runs. A collection joins the set by saying so in
 * its own schema doc. See docs/subsystems/archive.md.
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
    }
  | {
      /**
       * Never wiped, in any mode, and copied every night (durable-record
       * D1). With `only`, the rows outside the filter are wiped and the
       * rows inside it are kept reduced to what endures.
       */
      readonly verb: 'durable';
      readonly because: string;
      /** Which count of the Record's dashboard these rows are. */
      readonly tally?: 'identities' | 'standing';
      readonly only?: {
        readonly derivation: 'character-records';
        /** The rows that endure, as a Mongo filter. */
        readonly rows: Readonly<Record<string, unknown>>;
      };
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
  [Collections.AccountabilityEvents]: { verb: 'wipe' },
  [Collections.AppSettings]: {
    verb: 'keep',
    because:
      '⚠⚠ the job reads its own arming and its own reset POLICY from ' +
      'here; wiping it would disarm the job and silently retract the ' +
      'front door\'s notice on the first run',
  },
  [Collections.ArchiveEvents]: {
    verb: 'durable',
    because:
      'the Record\'s own log; an act on the Record that a reset could ' +
      'erase is no record at all (durable-record D7)',
  },
  [Collections.AuthoringEvents]: { verb: 'wipe' },
  [Collections.Ballots]: {
    verb: 'keep',
    because:
      'a nightly reset must never lose the ballots of a vote still open — ' +
      'an advisory jury may stay open for days, and its ballots are ' +
      'counted only when it ends',
  },
  [Collections.BankAccounts]: { verb: 'wipe' },
  [Collections.BankLedger]: { verb: 'wipe' },
  [Collections.BankSupply]: { verb: 'wipe' },
  [Collections.Beliefs]: { verb: 'wipe' },
  [Collections.Blueprints]: { verb: 'wipe' },
  [Collections.Channels]: { verb: 'wipe' },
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
    verb: 'keep',
    because:
      'every row is of a DECLARED document kind — an undeclared kind is ' +
      'refused at the write (naming overhaul A1) — so the whole ' +
      'collection is kept: pack-installed reference documents (emotes, ' +
      'recipes, command views…), published press releases (the front door ' +
      'reads them without an account), and the filed records (herds, ' +
      'water rights, bills of lading, receipts, rate cards, maps) — a ' +
      'record of something that happened, which nothing may erase because ' +
      'a night went by.',
  },
  [Collections.ForumBoards]: { verb: 'wipe' },
  [Collections.ForumEntries]: { verb: 'wipe' },
  [Collections.ForumEvents]: { verb: 'wipe' },
  [Collections.ForumSubjects]: { verb: 'wipe' },
  [Collections.ForumVotes]: { verb: 'wipe' },
  [Collections.GoogleProfiles]: {
    verb: 'durable',
    because:
      'the login that finds a person\'s account again; without it the ' +
      'account is unreachable (durable-record)',
  },
  [Collections.Groups]: { verb: 'wipe' },
  [Collections.Hires]: {
    verb: 'keep',
    because:
      'a nightly reset must never lose an application, an outcome, a ' +
      'decline\'s note or the record of who was appointed; the record is ' +
      'the realm\'s, not the day\'s',
  },
  [Collections.HolderSnapshots]: {
    verb: 'durable',
    because:
      'a character\'s record is the person\'s face in the world; only what ' +
      'char-gen chose endures (name, species, pronouns and the like), ' +
      'reduced in place, and every other record is world state and wiped ' +
      '(durable-record D3, D4)',
    only: {
      derivation: 'character-records',
      rows: { scope: { $regex: '^/platform/agent/Avatar/' } },
    },
  },
  [Collections.KickProfiles]: {
    verb: 'durable',
    because:
      'a linked login, the same as Google\'s; its tokens stay sealed under ' +
      'TOKEN_ENC_KEY (durable-record)',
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
  [Collections.OfficeHolders]: {
    verb: 'durable',
    because:
      'an office its own act would empty is no office, and the ' +
      'legislature rebuilds from its seats (durable-record)',
  },
  [Collections.PackInstalls]: {
    verb: 'keep',
    because:
      'the pack installer’s ledger — the baselines the next boot’s ' +
      'three-way reconcile compares against; wiping it would re-run the ' +
      'one-time adoption and silently overwrite operator divergence',
  },
  [Collections.ParcelEvents]: { verb: 'wipe' },
  [Collections.Parcels]: { verb: 'wipe' },
  [Collections.Participation]: {
    verb: 'durable',
    because:
      'the fold of participation_events, carried so a restored figure is ' +
      'exact at the copy\'s moment (durable-record D5)',
  },
  [Collections.ParticipationEvents]: {
    verb: 'durable',
    because:
      'accrued standing — the record a person earned and the legislature ' +
      'is built from (durable-record)',
    tally: 'standing',
  },
  [Collections.Parties]: { verb: 'wipe' },
  [Collections.PlayerFrames]: { verb: 'wipe' },
  [Collections.Positions]: {
    verb: 'durable',
    because:
      'a holder\'s stake is standing; a stake on a bill the reset removed ' +
      'is inert, not wrong (durable-record)',
    tally: 'standing',
  },
  [Collections.Producer]: {
    verb: 'durable',
    because:
      'the fold of producer_events, carried so a restored figure is exact ' +
      'at the copy\'s moment (durable-record D5)',
  },
  [Collections.ProducerEvents]: {
    verb: 'durable',
    because:
      'accrued standing — the record a person earned and the legislature ' +
      'is built from (durable-record)',
    tally: 'standing',
  },
  [Collections.Renown]: {
    verb: 'durable',
    because:
      'the fold of renown_events, carried so a restored figure is exact ' +
      'at the copy\'s moment with no window reading zero (durable-record ' +
      'D5)',
  },
  [Collections.RenownEvents]: {
    verb: 'durable',
    because:
      'accrued standing — the record a person earned and the legislature ' +
      'is built from (durable-record)',
    tally: 'standing',
  },
  [Collections.Transcripts]: { verb: 'wipe' },
  [Collections.TwitchProfiles]: {
    verb: 'durable',
    because:
      'a linked login, the same as Google\'s; its tokens stay sealed under ' +
      'TOKEN_ENC_KEY (durable-record)',
  },
  [Collections.Users]: {
    verb: 'durable',
    because:
      'an account is a person, and the legislature is rebuilt from its ' +
      'members — the irreplaceable minimum (durable-record)',
    tally: 'identities',
  },
  [Collections.Votes]: {
    verb: 'keep',
    because:
      'a nightly reset must never lose a vote, its ballots or its totals ' +
      '— a jury\'s advice stands beside a verdict; the record is the ' +
      'realm\'s, not the day\'s',
  },
  [Collections.Wiki]: { verb: 'wipe' },
  [Collections.WikiRevisions]: { verb: 'wipe' },
  [Collections.WorldState]: {
    verb: 'durable',
    because:
      'copied with the durable set, so a restored character\'s age is ' +
      'right (durable-record). And never wiped: the world clock. Time is ' +
      'not player state, and a calendar that restarts at zero every ' +
      'morning makes every in-world date a lie',
  },
};
