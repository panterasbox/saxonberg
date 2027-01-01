/**
 * PersonaMixin — the *claimed self-narrative* identity layer.
 *
 * Carries `bio` — free-form authored prose about who you are across
 * time, editable forever — and the chronicle face (claims and deeds).
 * Char-gen leaves the bio empty: who you were before you came is the
 * lineage slate's, not a pick at intake.
 *
 * Composed on `Character`, so PCs and any future *storied* NPC carry
 * it.
 *
 * What `Persona` is NOT for:
 *   - *witnessed* deeds → breadcrumbs (own substrate, deferred).
 *   - *perceived* body description → `Visible.getLong` (sense/light-
 *     gated, viewer-relative).
 *   - *proper-name* identity → `Named` (name/surname/nickname).
 * Persona is the self you author and claim, not what others witness or
 * perceive.
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { CommandContributions } from '../../api/command';
import { Stuff as StuffBase } from '../stuff/Stuff';
import type { Stuff } from '../stuff/Stuff';
import { ExecutionContextApi } from '../../api/execution-context';
import { ProxyApi } from '../../api/proxy';
import { SettingTypes, type SettingsSchemaEntry } from '../shell/Environment';
import ChronicleEntry from '../chronicle/ChronicleEntry';
import type {
  ChronicleEntryFields,
  ChronicleClaimSeed,
} from '../chronicle/ChronicleEntry';
import { ProseApi } from '../../api/prose';
import { WorldClockApi } from '../../api/worldclock';
import { PersistApi } from '../../api/persist';
import { CallSecurity, Final, Unshadowable } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import { CultureApi } from '../../api/culture';
import type { ActDone, ActOutcome, ActRefusal } from '../craft/ActPlan';
import { Refusal } from '../errors';
import { MixinApi } from '../../api/mixin';
import { AccessApi } from '../../api/access';

/**
 * ⭐ A chronicle as `viewer` may read it (controller-liquidity W8): the bio,
 * the prologue claims in authored order and the deeds by game time —
 * partitioned, never interleaved. `self` says the viewer reads their own.
 */
export type ChronicleRecord = ActOutcome<{
  bio: string;
  claims: readonly ChronicleEntry[];
  deeds: readonly ChronicleEntry[];
  self: boolean;
}>;

/** A media key: plain path segments ending in an image extension. */
const AVATAR_KEY_RE = /^[a-z0-9][a-z0-9._-]*(\/[a-z0-9][a-z0-9._-]*)*\.(png|jpe?g|webp|gif|svg)$/i;

/** Public shape provided by PersonaMixin. */
export interface Persona {
  getBio(): string;
  setBio(value: string): void;
  getAvatarImage(): string | null;
  setAvatarImage(value: string | null): void;
  chooseAvatarImage(
    value: string | null
  ): ActDone<{ key: string | null }, ActRefusal<'avatar-not-a-key', { given: string }>>;
  recordClaim(fields: ChronicleEntryFields): Promise<void>;
  recordDeed(fields: ChronicleEntryFields): Promise<void>;
  recordChronicleOnce(
    key: string,
    fields: ChronicleEntryFields,
  ): Promise<void>;
  /**
   * The owner's full ledger. ⚠ A PLAYER's answers by their
   * `privacy.history` (privacy-holes D8): to themselves, the system, and
   * whoever the setting admits; anyone else is refused
   * `history-kept-private`. An authored character's is public.
   */
  chronicleEntries(): Promise<ChronicleEntry[]>;
  /**
   * ⭐ The chronicle as whoever is acting may read it — `chronicle`'s read
   * (refused as {@link Persona.chronicleEntries} is). `self` is whether the
   * one acting is this person, read from the execution context like the
   * gate itself, never from a parameter (D102).
   */
  chronicleRecord(): Promise<ChronicleRecord>;
  hasClaimed(key: string): Promise<boolean>;
  hasDone(key: string): Promise<boolean>;
  seedChronicleClaims(seeds: ChronicleClaimSeed[]): Promise<void>;
  /**
   * ⭐ Give this person an upbringing (culture-language D3): raised in the
   * culture at `culturePath`, in the locality at `localityPath`. The
   * culture's language becomes known, the deed *"Raised in <culture>."* is
   * written once, and the culture's seed is laid once.
   */
  raiseIn(culturePath: string, localityPath: string): Promise<void>;
}

/** The chronicle key an upbringing is recorded under — one per person. */
export const UPBRINGING_KEY = 'upbringing';

/** The archetype a culture's starting seed is stamped with (beside `species`). */
export const CULTURE_SEED_ARCHETYPE = 'culture';

/* ────────── the chronicle mint path (module-private) ──────────
 * Moved in whole from the retired ChronicleLogic (the ledger owner
 * face of the Api OO sweep): the single build seam and its helpers.
 */

/** Persistence is a no-op unless Mongo is connected (tests, pre-boot). */
function chronicleActive(): boolean {
  return PersistApi.isConnected();
}

/** The durable owner key, or `null` for a session-ephemeral owner. */
function ownerKey(owner: Stuff): string | null {
  return owner.getIdentityPath();
}

/**
 * ⭐ A player's history answers by their `privacy.history` (privacy-holes
 * D8): the read asks its subject, so every route gets the same answer. An
 * authored character (`getPlayerId() === null`) is public and unasked —
 * chronicle.md's discriminator. A player body that keeps no privacy
 * settings fails closed.
 */
function requireHistoryShown(owner: Stuff): void {
  if (owner.getPlayerId() === null) return;
  const key = owner.getIdentityPath();
  if (key !== null && AccessApi.isReader([key])) return;
  if (MixinApi.isPrivacy(owner) && owner.showsTo('history')) return;
  throw new Refusal('history-kept-private', { subject: owner.getPresentation() });
}

/**
 * The single build seam: resolve fields into one persisted
 * {@link ChronicleEntry}. Renders prose when a `template` is given (the
 * one "deed text via ProseApi" point), and stamps the game-time witness
 * onto a deed when `when` is omitted (the one "timestamp is the
 * witness" point). A claim forces `when = null` and keeps `order`; a
 * deed forces `order = null`.
 */
async function buildAndSave(
  ownerId: string,
  fields: ChronicleEntryFields,
): Promise<void> {
  const entry = new ChronicleEntry();
  entry.owner = ownerId;
  entry.kind = fields.kind ?? 'deed';
  entry.text =
    fields.template !== undefined
      ? ProseApi.format(fields.template, fields.vars ?? {}).toString()
      : (fields.text ?? '');
  entry.when =
    entry.kind === 'deed'
      ? (fields.when ?? WorldClockApi.getNow().rawValue())
      : null;
  entry.order = entry.kind === 'claim' ? (fields.order ?? null) : null;
  entry.where = fields.where ?? null;
  entry.who = fields.who ?? [];
  entry.tags = fields.tags ?? [];
  entry.key = fields.key ?? null;
  entry.archetype = fields.archetype ?? '';
  await entry.save();
}

/** Shared mint path — no-ops without a durable owner key / connection. */
async function recordImpl(
  owner: Stuff,
  fields: ChronicleEntryFields,
): Promise<void> {
  if (!chronicleActive()) return;
  const ownerId = ownerKey(owner);
  if (!ownerId) return;
  await buildAndSave(ownerId, fields);
}

export function PersonaMixin<TBase extends MixinConstructor>(Base: TBase) {
  // Declared-then-returned (the Meltable shape) so method decorators
  // are legal — a class EXPRESSION cannot carry them.
  class PersonaMixin extends Base {
    static _mixinName = 'PersonaMixin';
    static fieldMeta: FieldMeta = {
      bio: { persistent: true, authorable: true },
      avatarImage: { persistent: true, authorable: true },
    };

    /**
     * Self-only verbs Persona affords. `chronicle` is a zero-arg
     * read-only self-view over the Persona-owned identity (bio + any
     * authored prologue + the character's deeds) — so Persona, which
     * already owns the bio, is its conceptual home. The
     * mixin-level static is collected by the command affordance walk
     * (`collectBucketDefs` → `MixinApi.queryMixins`), exactly like
     * `PerceiverMixin`'s self verbs.
     */
    static commandContributions: CommandContributions = {
      self: [
        'platform/cmd/charactergen/chronicle.yaml',
        'platform/cmd/charactergen/traits.yaml',
        'platform/cmd/social/people/standing.yaml',
        'platform/cmd/social/people/who.yaml',
        'platform/cmd/social/people/score.yaml',
        // ⛔ The verbs of membership in the Compact — `court`, `office`,
        // `committee`, `mod`, `conduct`, `government` — are NOT here: they
        // moved to `CitizenMixin` (lib/governance/Citizen.ts) in the court
        // build. Persona is the self you author and claim, not what you
        // belong to; and Persona sits on every Character, NPCs included.
        // ⭐ Polls (the court build): bare `poll` lists the open ones and
        // `poll <#>` reads one — open to anyone; `poll vote` is any
        // account's; who may `poll ask` is the poll's own logic's (D10).
        'platform/cmd/social/gathering/poll.yaml',
        // ⭐⭐ The `house` noun (banking) — the house app's reads and its
        // books' transactions: `house appoint` / `house dismiss` fill and
        // empty a chart, `house draw` takes the proprietor's draw
        // (controllers-are-io W7, D9 — the flat `appoint`, `dismiss` and
        // `draw` verbs until then). Universal for the reason `office` is:
        // the gate is the authority, not the affordance — the
        // `mustHoldAppointingAuthority` FIELD validator on the
        // organization argument, the seat `resolveHouse` reads, the
        // proprietorship a draw is resolved from. ⚠ *A verb nothing
        // confers is a verb nobody has*: `dismiss` answered `unknown-verb`
        // for everybody on its first drive run, with its controller tests
        // green, because nothing afforded it.
        'platform/cmd/banking/house.yaml',
        // ⭐ The `coffers` noun (banking) — what the ground you stand on
        // holds. Universal because anybody may put money in; who may read
        // it or take it out is the ground's to say, and it says no itself.
        'platform/cmd/banking/coffers.yaml',
        // ⭐ The `job` noun (work) — the job board's book and the
        // worker's side of a house's roster: `job apply` / `job quit`,
        // and `job fulfill` at the drop, away from any board (the flat
        // `apply`, `quit` and `fulfill` verbs until W7). Universal
        // because asking for work and leaving it are a person's own acts
        // and the ORGANIZATION is what refuses; the board subcommands bind
        // the board in reach and refuse where there is none.
        'platform/cmd/work/job.yaml',
        // The `clock` verb (employment) — start and end a shift at a
        // house that employs you. Universal, and the controller refuses
        // when you hold no job there or are not on their premises. A
        // shift is something you CHOOSE to start; holding a job puts you
        // on the chart, not on the clock.
        'platform/cmd/employment/clock.yaml',
        // The `title` verb (civics) — what ground you hold and what is
        // for sale. Universal for the same reason `government` is: your
        // own holdings are a self-read, and a plat book is public. The
        // one act that changes anything (`title buy`) gates itself on
        // standing at the Registry counter.
        //
        // ⭐⭐ `title transfer` and `title subdivide` — the other two acts
        // on ground you hold (flat verbs until controllers-are-io W8). They
        // were once afforded by NOTHING: every doc that said *"subdivide a
        // parcel"* was describing an Api from the player's side of a verb
        // that did not exist.
        //
        // **Your own holdings are a self-read, and the gate is the
        // authority, not the affordance.** Both controllers refuse through
        // `AccessApi.can`, which is where the authority lives — so a player
        // who holds nothing is TOLD that, rather than meeting a verb the
        // game claims not to understand.
        //
        // ⚠ Deliberately not `AuthorMixin`: that mixin's own comment
        // records the inverse mistake, where `press` sat on the author
        // list and became unaskable by ordinary players.
        'platform/cmd/civics/title.yaml',
      ],
      peers: [],
      environment: [],
    };

    /**
     * Per-character portrait override. Schema-on-owner: the portrait is
     * part of claimed identity, so its declaration lives on Persona.
     * Unset (`''`) by default — the effective portrait resolves on read
     * (`HasInteractive.getPortraitUrl`): this setting → the account's
     * Google photo → a client-generated placeholder. The default is
     * NEVER the account photo (that would freeze it stale); leaving it
     * unset keeps "default" legible and always reflects the current
     * account photo until the player explicitly overrides via `settings`.
     */
    static settings: SettingsSchemaEntry[] = [
      {
        key: 'identity.portrait',
        type: SettingTypes.String,
        default: '',
        description:
          'Your character portrait image URL. Leave unset to use your ' +
          'account photo; set a URL here to override it for this ' +
          'character.',
      },
    ];

    /**
     * Claimed narrative prose. Seeded at char-gen; editable later.
     */
    public bio: string = '';

    public getBio(): string {
      return this.bio;
    }

    public setBio(value: string): void {
      this.bio = (value ?? '').trim();
    }

    /**
     * ⭐ The player's own mark — the image that stands for this character
     * wherever the player is shown OUT of the fiction (the front page's
     * masthead first). Not `Visible.illustration`: that is how the body
     * LOOKS in the world; this is the mark the player chose (the founder's
     * is the NetHack `@`). A **bucket-relative media key**, never a URL
     * (media.md): the client resolves it against our media host, so the
     * front page never loads an image from a host a player names.
     */
    public avatarImage: string | null = null;

    public getAvatarImage(): string | null {
      return this.avatarImage;
    }

    /**
     * Set or clear (`null` / `""`) the avatar image. Refuses
     * (`avatar-not-a-key`) anything but a media key: plain path segments
     * ending in an image extension — no scheme, no host, no `..`.
     */
    public setAvatarImage(value: string | null): void {
      const raw = (value ?? '').trim().replace(/^\/+/, '');
      if (raw === '') {
        this.avatarImage = null;
        return;
      }
      if (!AVATAR_KEY_RE.test(raw) || raw.split('/').includes('..')) {
        throw new Refusal('avatar-not-a-key', { given: raw });
      }
      this.avatarImage = raw;
    }

    /**
     * ⭐ The act behind `player avatar` (controllers-are-io): choose, or
     * clear with `null`, this character's avatar image. The rule — a media
     * key, never a URL — is `setAvatarImage`'s; this answers the outcome the
     * controller words, refused `avatar-not-a-key` with what was given.
     */
    public chooseAvatarImage(
      value: string | null
    ): ActDone<{ key: string | null }, ActRefusal<'avatar-not-a-key', { given: string }>> {
      try {
        this.setAvatarImage(value);
      } catch (err) {
        if (err instanceof Refusal && err.reason === 'avatar-not-a-key') {
          return { ok: false, reason: 'avatar-not-a-key', facts: { given: String(err.facts.given ?? '') } };
        }
        throw err;
      }
      return { ok: true, facts: { key: this.avatarImage } };
    }

    /* ────────── the chronicle owner face (the OO sweep) ──────────
     *
     * ⚠ Gate note, recorded: the plan called for a witness-gated
     * `recordDeed` (a closed FromController/FromClass arm list) and a
     * self-callable `recordClaim`. Grounding found the writer set OPEN
     * BY DESIGN: content packs mint claims and deeds as a normal
     * authoring act (arcana's StudyController, the retail menu, the
     * script interpreter's can-make deed), and a kernel gate cannot
     * enumerate optional packs without coupling the kernel to them —
     * the exact anti-pattern the pack system forbids. So the mutators
     * are UNGATED (P5 parity with the retired Public statics) and
     * SEALED — the append-only invariant and the single build seam are
     * the enforced properties; who may witness what remains a review
     * concern, as it was.
     */

    /**
     * Mint a **claim** — the self-authored, contestable narrative kind
     * (`when = null`; `order` kept).
     */
    @Final
    @Unshadowable
    public async recordClaim(fields: ChronicleEntryFields): Promise<void> {
      return recordImpl(this as unknown as Stuff, {
        ...fields,
        kind: 'claim',
      });
    }

    /**
     * Mint a **deed** — the witnessed kind; the game-time witness is
     * stamped when `when` is omitted. `recordDeed` unqualified belongs
     * to the chronicle — the subsystem whose doc owns the word (P4).
     */
    @Final
    @Unshadowable
    public async recordDeed(fields: ChronicleEntryFields): Promise<void> {
      return recordImpl(this as unknown as Stuff, { ...fields, kind: 'deed' });
    }

    /**
     * Category-first idempotent mint: the first entry under `key` (for
     * this owner) wins; later calls no-op. The find-then-save is on the
     * WRITE path only (the belief upsert's argument).
     */
    @Final
    @Unshadowable
    public async recordChronicleOnce(
      key: string,
      fields: ChronicleEntryFields,
    ): Promise<void> {
      if (!chronicleActive()) return;
      const ownerId = ownerKey(this as unknown as Stuff);
      if (!ownerId) return;
      const [existing] = await ChronicleEntry.find({ owner: ownerId, key });
      if (existing) return;
      await buildAndSave(ownerId, { ...fields, key });
    }

    /** See {@link Persona.chronicleEntries}. */
    public async chronicleEntries(): Promise<ChronicleEntry[]> {
      requireHistoryShown(this as unknown as Stuff);
      return this.ledger();
    }

    /**
     * The ledger unasked — for the owner's own key checks
     * ({@link hasClaimed}, {@link hasDone}), which answer one yes/no about
     * a key the mechanic names and never hand the rows out.
     */
    private async ledger(): Promise<ChronicleEntry[]> {
      if (!chronicleActive()) return [];
      const ownerId = ownerKey(this as unknown as Stuff);
      if (!ownerId) return [];
      return ChronicleEntry.find({ owner: ownerId });
    }

    /** See {@link Persona.chronicleRecord}. */
    public async chronicleRecord(): Promise<ChronicleRecord> {
      const self = this as unknown as Stuff;
      const actor = ExecutionContextApi.getActor();
      const own = actor instanceof StuffBase && ProxyApi.identityOf(actor) === ProxyApi.identityOf(self);
      const entries = await this.chronicleEntries();
      const claims = entries
        .filter((e) => e.kind === 'claim')
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      const deeds = entries
        .filter((e) => e.kind === 'deed')
        .sort((a, b) => (a.when ?? 0) - (b.when ?? 0));
      return { ok: true, facts: { bio: this.getBio(), claims, deeds, self: own } };
    }

    /**
     * Has the owner filed a **claim** under `key`? The read half of
     * {@link recordClaim}, which already existed without it — every
     * consumer had to pull the whole ledger and filter it by hand, which
     * is how four `Knowledge.knowsOf(actor, …)` statics came to exist.
     *
     * ⭐ Deliberately key-agnostic: the kernel learns no content word.
     * `recipe-known:<id>` and `spell-known:<path>` are vocabularies their
     * own subsystems own.
     */
    public async hasClaimed(key: string): Promise<boolean> {
      const entries = await this.ledger();
      return entries.some((e) => e.kind === 'claim' && e.key === key);
    }

    /** Has the owner filed a **deed** under `key`? {@link recordDeed}'s read half. */
    public async hasDone(key: string): Promise<boolean> {
      const entries = await this.ledger();
      return entries.some((e) => e.kind === 'deed' && e.key === key);
    }

    /**
     * ⭐⭐ **An upbringing** (culture-language D3) — the ONLY kernel read of
     * a person's culture after name suggestion (the no-degree rule,
     * `lint:no-degree`). Four things, in this order:
     *
     *   1. **every call, idempotent** — the culture's language becomes
     *      known (`addLanguage`; a common language is known already). This
     *      runs at every mint because a `Cast` is re-minted at a restart
     *      and its languages are not otherwise restored.
     *   2. **once, by the ledger** — the deed *"Raised in <culture's
     *      name>."*, dated before every other deed (`when: 0`), recording
     *      the place as well as the culture (`where`, the `culture:` tag).
     *      The line always prints the culture's name, never the place (G15).
     *   3. **once, when no `culture`-stamped claim exists** — the culture's
     *      `seed` into the trait ledger, light and fading like the species
     *      seed beside it.
     *   4. **once, when the palate has no childhood** — what the people eats
     *      (`foodways`) becomes what this person ate as a child. The palate
     *      keeps foods and not whose they were, so nothing after this can ask.
     *
     * Callers: char-gen's commit (players) and `CastMixin.seedUpbringing`
     * (a Cast row naming an `upbringing:`). An `Extra` carries this and
     * nobody calls it — a role has no history (F2).
     */
    @CallSecurity(
      SecurityPolicies.AnyOf(
        SecurityPolicies.SelfOnly,
        SecurityPolicies.FromModule('/platform/idea/cmd/charactergen/EmbodyController'),
        // ⚠ `commit` runs on the confirm subclass, whose module is the
        // caller the gate reads (as `seedSpeciesTemperament`).
        SecurityPolicies.FromModule('/platform/idea/cmd/charactergen/EmbodyConfirmController'),
      ),
    )
    @Final
    @Unshadowable
    public async raiseIn(culturePath: string, localityPath: string): Promise<void> {
      const self = this as unknown as Stuff;
      const culture = await CultureApi.cultures().ensure(culturePath);
      // (1) The native language — every call.
      if (culture.language !== null && MixinApi.isLinguist(self)) {
        await self.addLanguage(culture.language);
      }
      // (2) The deed — once, by the ledger.
      await this.recordChronicleOnce(UPBRINGING_KEY, {
        kind: 'deed',
        when: 0,
        text: `Raised in ${culture.name}.`,
        where: localityPath,
        tags: [UPBRINGING_KEY, `culture:${culture.path}`],
      });
      // (3) The culture's seed — once, by the trait ledger's own archetype.
      if (culture.seed.length > 0 && MixinApi.isDispositioned(self)) {
        const existing = await self.dispositionEntries();
        if (!existing.some((e) => e.kind === 'claim' && e.archetype === CULTURE_SEED_ARCHETYPE)) {
          await self.seedTraitClaims(
            culture.seed.map((s) => ({
              disposition: s.disposition,
              valence: s.valence,
              archetype: CULTURE_SEED_ARCHETYPE,
            })),
          );
        }
      }
      // (4) What they ate as a child — once, by the palate itself.
      if (MixinApi.isPalate(self)) await self.seedChildhood(culture.foodways.map((f) => f.food));
    }

    /** Seed the char-gen claim prologue (each `kind: 'claim'`, ordered). */
    @Final
    @Unshadowable
    public async seedChronicleClaims(
      seeds: ChronicleClaimSeed[],
    ): Promise<void> {
      if (!chronicleActive()) return;
      const ownerId = ownerKey(this as unknown as Stuff);
      if (!ownerId) return;
      for (const seed of seeds) {
        await buildAndSave(ownerId, {
          kind: 'claim',
          text: seed.text,
          order: seed.order,
          archetype: seed.archetype,
        });
      }
    }
  }
  return PersonaMixin;
}
