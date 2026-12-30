/**
 * OrganismMixin — biological identity for an actor or in-world Thing.
 *
 * Composing this mixin says: "this Stuff is a member of a species and
 * carries the biological state that follows from that — age, lifecycle
 * state, optionally sex." Avatars compose it via Character (so every
 * player is an Organism). Plant-Things, NPC-fauna, and similar in-world
 * Stuff compose it on their own concrete class.
 *
 * Detached tissue is NOT an Organism. The apple-on-the-ground case is
 * Tangible (made of fruit-flesh) but not Organism — its parent tree is
 * the organism, the apple is bulk material. (See race.md.)
 *
 * **Cross-reference shape (LOCKED).** `_speciesPath` is the persistent
 * field; `getSpecies()` resolves on each call via
 * `StuffApi.findByTemplatePath`. HMR-safe; no instance cache.
 *
 * ⭐⭐ **Sex lives HERE**, absorbed from the retired `SexedMixin`.
 *
 * It was always a facet of this concept rather than a peer: `Organism`
 * already declared `getSex()` and delegated to `SexedMixin` when
 * composed, while `SexedMixin` read this host's SPECIES to know which
 * values are legal. Two mixins pointing at each other to express one
 * fact.
 *
 * ⚠⚠ Merged for a second and harder reason. `CreatureBase` was a
 * 21-deep class-factory chain sitting exactly on TypeScript's
 * inference ceiling — adding ANY mixin there collapsed `Avatar` to
 * `never` (measured; an empty do-nothing mixin does it too, under both
 * `tsc` and the Go rewrite). **Composition depth is a budgeted
 * resource**, so a 95-line near-stateless capability composed by
 * exactly one class does not get its own layer. See
 * `docs/slates/builds/slotted-split-slate.md`.
 *
 * ⚠ A host whose species declares `sexDeterminationSystem: 'none'`
 * (v1 plants) still answers `null` and still rejects every `setSex` —
 * the empty valid-set does that, exactly as before. What changes is
 * that such a host now carries a null `sex` field it did not before.
 *
 * Sexed is biology, not gender: `GenderedMixin` (pronouns, social
 * presentation) stays separate and composes orthogonally.
 */

import { SEXES_BY_SYSTEM } from "./SexDetermination";
import type { Body } from './Body';
import type { BodyVariant } from './Species';
import type { MixinConstructor, FieldMeta } from '../mixin';
import { StuffApi } from '../../api/stuff';
import { MixinApi } from '../../api/mixin';
import type { Stuff } from '../stuff/Stuff';
import { Stuff as StuffBase } from '../stuff/Stuff';
import { GrammarApi } from '../../api/grammar';
import type { NounPhrase } from '../description/NounPhrase';
import type { FieldMark } from './FieldMark';
import { WorldClockApi } from '../../api/worldclock';
import { TemplatePaths } from '../paths';
import type Species from './Species';
import type { LifeStage } from './Species';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import { Inheritance, type BodyHeritage, type BodyLocus, type KindMeasures } from './Inheritance';
import type { MarkupAugmenter } from '../../api/mml';
import { ConditionApi } from '../../api/condition';
import { SpeciesApi } from '../../api/species';
import { AccessApi } from '../../api/access';
import { WikiApi } from '../../api/wiki';
import type { SubscribableFieldDescriptor } from '../../api/subscription';
import type { RungChip } from '@saxonberg/types';

/**
 * ⭐ **How far one viewer can tell what kind of living thing this is**
 * (species W5, plan D12) — the rung of the living tree the read stopped at.
 * Worked out by the recognition face for one call; it is not kept.
 *
 * - `node` — the path of the species or rung it names (the kingdom at the
 *   floor; the WRONG species when `mistaken`).
 * - `folkName` — the words for it, article and all: *a lambret*,
 *   *something like a cat*, *some small animal*. `phrase` is the same as a
 *   `NounPhrase`, so a sentence can take its definite or bare form.
 * - `marks` — the node's marks this viewer perceived now.
 * - `how` — `familiar` (known by sight or by encounters), `skill` (read by
 *   the natural-history band a mark asks — an exercise), `told` (a belief
 *   somebody gave them, true or not), `floor` (nothing resolved).
 * - `mistaken` — the read named a species the viewer knows that this only
 *   resembles. The fiction never says so; it is here for the tests and the
 *   tools.
 */
export interface RungRead {
  node: string;
  folkName: string;
  phrase: NounPhrase;
  marks: readonly FieldMark[];
  how: 'familiar' | 'skill' | 'told' | 'floor';
  mistaken: boolean;
}

/**
 * ⭐ What a teller says a living thing (not a person) IS when they point it
 * out (species W6, `AcquaintanceMixin.pointOut`) — worked out by the recognition face
 * at the teller's own read: its `name` if it has one, its kind at the rung
 * the teller can tell (a plant by its common name), and `said`, the line
 * aloud (*That's Pilot — he's a lambret.*). `believedKind` is the node the
 * listeners are told; `null` at the floor (*some small animal* is no kind).
 */
export interface Telling {
  name: string | null;
  said: string;
  believedKind: string | null;
}

/**
 * ⭐ The recognition face's living-thing half (species W5/W6), declared
 * HERE — beside the organism that asks it — onto the one face the Stuff
 * base registers (`BootstrapManager.installFrameworkWiring`, the
 * registry-class-handoff that keeps `RecognitionLogic` out of the base's
 * import graph). The base declares what any thing needs (describe,
 * keywords, the render frame); this module adds what only a body is read
 * by, so `Stuff` names no species and no cast reaches these members.
 */
declare module '../stuff/Stuff' {
  interface RecognitionFace {
    /**
     * ⭐ The rung of the living tree `viewer` can tell `target` to (species
     * W5, D12) — `null` for a thing that is not alive, a viewer who cannot
     * perceive, or a tree whose kingdom names nothing (a plant, a fungus, a
     * construct read as their kind, as before).
     */
    rungOf(viewer: Stuff, target: Stuff): RungRead | null;
    /** Read what the rung read needs that loads on use (the realm's list) — a look's preload. */
    warmRungRead(): Promise<void>;
    /**
     * ⭐ What `teller` says `subject` is when pointing it out (species W6) —
     * `null` for a person (told by name, not by this), a thing that is not
     * alive, or one the teller has nothing to say of.
     */
    tellingOf(teller: Stuff, subject: Stuff): Telling | null;
    /**
     * ⭐ The one belief sink behind both tellings (`introduce <person>`,
     * `point <creature>` — the 2026-12-17 ruling): everyone who perceives
     * `teller`, but the subject, holds a `told` record of `subject` sourced
     * to the teller — true or not. `personsOnly` (a point) passes over an
     * animal: a creature that hears what a lambret is learns nothing.
     */
    tellAround(
      teller: Stuff,
      subject: Stuff,
      told: { name: string | null; believedKind: string | null },
      personsOnly: boolean,
    ): void;
    /**
     * ⭐ The floor a living thing that is NOT a person reads at when its
     * kind cannot be told (D12 step 5, G15) — its kingdom's folk name,
     * sized by its mass: *some small animal*. `null` for a person (who is
     * *someone*), a thing that is not alive, or a tree whose kingdom names
     * nothing (a plant).
     */
    floorOf(target: Stuff): NounPhrase | null;
  }
}

/**
 * What a PERSON is called when nothing names them. ⭐ `someone` is a
 * person's word: an animal nothing names reads at its floor (*some small
 * animal*).
 */
const UNNAMED_PERSON = 'someone';

/** The part whose loss before maturity makes a male neutered (D8). */
const NEUTERING_PART = 'gonads';

const SECONDS_PER_GAME_DAY = 86_400;

/** A machine's lifecycle — the states that make a body a made one (`isMadeBody`). */
const MADE_LIFECYCLE_STATES: readonly string[] = ['powered', 'unpowered', 'destroyed'];

export interface Organism {
  getSpecies(): Species | null;
  /**
   * ⭐⭐ The body of THIS organism (organism-biology D1, S3) — its
   * species' body for its kind, sex and stage. Every anatomy reader asks
   * here, never `getSpecies()?.getBodyPlan()`. A method, so a timed
   * shadow (polymorph) can answer a different body. `null` with no
   * resolvable species or plan.
   */
  getBody(): Body | null;
  /** ⭐ Which form of its species this body is: its sex and life stage (D8). */
  getVariant(): BodyVariant;
  /**
   * ⭐ The words this body answers to now (D8) — its species' words for its
   * form, the most specific first (a calf, a bull, a cow). Read late, so a
   * calf that grows up answers to its adult name with nothing re-stamped.
   */
  getCommonNames(): readonly string[];
  /**
   * ⭐ The rung of the living tree `viewer` can tell this to (species W5,
   * D12): the node, its folk name, the marks perceived and how it was
   * known — `null` when this is not read by its kind (a plant, a viewer
   * who cannot perceive). What the naming ladder's kind rung
   * (`kindPhrase`) names a body by is this read's words; the client's
   * species chip needs the node as well.
   */
  rungFor(viewer: Stuff): RungRead | null;
  /**
   * The species row this body CITES — whether or not that row is
   * resident (`getSpecies()` answers only for a resident one). A body
   * citing a cold species is what the sentience gate fails closed on.
   */
  getSpeciesPath(): string | null;
  /**
   * ⭐ Is this body a PERSON — does its species compose Personhood (species
   * D5)? ⭐⭐ **Fails closed**: a body that CITES a species whose row is not
   * resident answers `true` — the cautious branch (consent, blame, no cull)
   * — never a thing. Only a body citing no species at all is not a person.
   * The question every reader of the retired `sentient` flag was asking.
   */
  isPerson(): boolean;
  /**
   * ⭐ Load the cited species row (load on use) and answer it — `null`
   * when the body cites none or the row does not stand up. Awaited where
   * a body comes into the world (created, restored), so the sync reads
   * that hang off it — the body plan, the hands, the frame mass — see a
   * resident row.
   */
  ensureSpecies(): Promise<Species | null>;
  setSpecies(value: Species | null): void;
  getAge(): number;
  /** Back-date the birthday so this body is `value` game days old. */
  setAge(value: number): void;
  /**
   * ⭐ The seed of everything this body was BORN with — its size, its blood
   * type, what it likes: one individual's, the same for its whole life.
   */
  bornKey(): string;
  /** The place's line this copy of a row was staged for; `''` on anyone with an identity of their own. */
  getBornLine(): string;
  setBornLine(line: string): void;
  /** The body's parents, by their sizes and by what they were born liking, or `null` when nobody recorded them. */
  bodyHeritage(): BodyHeritage | null;
  /**
   * ⭐ A measure this body was born with, metres: stated on its row, else
   * inherited. Its kind's mean when nothing says which individual it is;
   * `null` when its kind has no such measure to read. `body` is this body's
   * own ({@link getBody}), for a caller that has it in hand.
   */
  bornMeasure(locus: BodyLocus, body?: Body | null): number | null;
  /**
   * How far from its kind's mean this body's measure stands, in its kind's own
   * spread; `null` for a kind that does not vary (a construct is its plan's size).
   */
  bornScore(locus: BodyLocus): number | null;
  setBornStature(value: number | null): void;
  setBornFoot(value: number | null): void;
  /** ⭐ Game-seconds this organism was born; `0` = unknown. */
  getBornAt(): number;
  setBornAt(value: number): void;
  /** ⭐ Game-seconds it died; `0` while it lives. The dead stop ageing. */
  getDiedAt(): number;
  /** Age in GAME DAYS — `(diedAt ?? now) − bornAt`, derived, never stored. */
  getAgeDays(): number;
  /**
   * The life stage, or `null`. ⚠⚠ **Always `null` for a body somebody
   * plays** — a player's age is seniority and must never be an input to
   * a capability. Also `null` for a species with no authored curve.
   */
  getLifeStage(): LifeStage | null;
  /** Has it reached breeding age? `false` when unmodelled or played. */
  isMature(): boolean;
  /** Kill it if it is past its span — animals only, never a person. */
  reconcileSenescence(): void;
  getLifecycleState(): string;
  setLifecycleState(value: string): void;
  /** Lifecycle predicates — the organism answers for its own state. */
  isAlive(): boolean;
  isDead(): boolean;
  isUndead(): boolean;
  isPowered(): boolean;
  /** Runs living processes? Neither `!isDead()` nor `isAlive()` — see impl. */
  isLivingBody(): boolean;
  /** A made body — its lifecycle a machine's (powered · unpowered · destroyed)? */
  isMadeBody(): boolean;
  getSex(): string | null;
  setSex(value: string | null): void;
  getValidSexSet(): readonly string[];
  /**
   * ⭐ May `by` slaughter this body, and if not, the most specific true
   * reason (controller-liquidity W10): alive, identifiable, not somebody,
   * not named, with something on it worth the killing. @hook — a keeper's
   * herd adds its book (`not-keeper`).
   */
  slaughterRefusal(by: Stuff): Promise<SlaughterRefusal | null>;
  /**
   * ⭐ The kill: the slayer bloodied with this body's blood, then the ONE
   * lethal call a fight makes (`ConditionApi.die`). @hook — a head out of
   * a herd writes itself out of the book after it, and answers
   * `recordFailed` (the record left as it was) when that write failed.
   */
  slaughter(by: Stuff): Promise<{ recordFailed: string | null }>;
}

/**
 * Why a body will not be slaughtered — closed, most specific first; the
 * `slaughter` verb words each. `not-keeper` is a herd's (ranching).
 */
export type SlaughterRefusal =
  | 'not-an-animal'
  | 'unidentified-species'
  | 'sentient'
  | 'named-animal'
  | 'no-yield'
  | 'not-keeper';

/**
 * ⭐⭐ **An old animal LOOKS old**, and that is the whole warning system.
 *
 * Band words, never a number and never a countdown: a keeper who is
 * paying attention sees the grey muzzle and has time to feel something
 * about it. ⚠ The stage is authored per species (`ageCurve.senescentAt`)
 * rather than derived from the span, so a species can be visibly old for
 * a long while, or barely at all.
 *
 * Players never reach this: `getLifeStage()` is `null` for a body with an
 * Interactive, because a birthday is worth having and a death clock is
 * not. ⚠ This DOES apply to every curved organism — the farm stock, not
 * only companions. That is the honest scope; narrowing it to pets would
 * be a guard re-narrowing the host, and an old ewe looks old too.
 */
const AGE_PHRASE: Partial<Record<LifeStage, string>> = {
  aged: 'It is grey about the muzzle and slow to rise.',
  senescent: 'It is very old.',
};

function ageAugmenter(text: string, host: Stuff, _viewer: Stuff): string {
  if (!MixinApi.isOrganism(host)) return text;
  if (host.isDestroyed()) return text;
  const stage = host.getLifeStage();
  const line = stage ? AGE_PHRASE[stage] : undefined;
  if (!line) return text;
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

/** How far the chip's page walk climbs before it gives up — a tree is shallower. */
const MAX_PAGE_WALK = 32;

/**
 * The chip for `stuff` as `viewer` reads it — `undefined` for a body with
 * its own picture (it shows that instead) or one the viewer cannot place.
 * ⭐ G14: the chip opens the NEAREST rung at or above the read with a page;
 * with none anywhere above, it carries no page and opens nothing.
 */
function rungChipOf(stuff: Stuff, viewer: Stuff): RungChip | undefined {
  if (!MixinApi.isOrganism(stuff)) return undefined;
  if (MixinApi.isVisible(stuff) && stuff.getIllustration()) return undefined;
  const read = stuff.rungFor(viewer);
  if (!read) return undefined;
  let page: string | null = null;
  const seen = new Set<string>();
  for (let path: string | null = read.node; path && !seen.has(path) && seen.size < MAX_PAGE_WALK; ) {
    seen.add(path);
    page = WikiApi.pageAbout(path);
    if (page) break;
    const node: Stuff | undefined = StuffApi.findByTemplatePath<Stuff>(path);
    path = MixinApi.isFieldMarked(node) ? node.treeNode().parentPath : null;
  }
  return { folkName: read.phrase.bare(), node: read.node, ...(page ? { page } : {}) };
}

/** Who may say how a body was born: its row, its record, and the test harness. */
const ItsRowAndRecord = SecurityPolicies.AnyOf(
  SecurityPolicies.SelfOnly,
  SecurityPolicies.NobodyActing,
  SecurityPolicies.FromModule('/platform/idea/TemplateApplier', { includeSubclasses: true }),
  SecurityPolicies.FromTemplate('/platform/idea/TemplateApplier'),
  SecurityPolicies.FromModule('/platform/idea/api/TestHarnessLogic#TestHarnessLogic'),
);

export function OrganismMixin<TBase extends MixinConstructor>(Base: TBase) {
  class OrganismMixin extends Base {
    static _mixinName = 'OrganismMixin';

    /** The age line an old body shows on `look`. See {@link ageAugmenter}. */
    static markupAugmenters: MarkupAugmenter[] = [ageAugmenter];

    /**
     * ⭐ The card's species chip (species D18, G14) — `rung`, for a body
     * with no picture of its own: the rung this viewer reads it at
     * (`rungFor`) and the wiki page the chip opens. Per viewer, and
     * a sight field: what you cannot see you cannot place.
     */
    static subscribableFields: SubscribableFieldDescriptor[] = [
      {
        name: 'rung',
        sense: 'vision',
        read: (stuff, viewer) => rungChipOf(stuff, viewer),
      },
    ];
    static fieldMeta: FieldMeta = {
      _speciesPath: { persistent: true, authorable: true, authorPicker: 'Species', ref: 'identity:constituent' },
      bornAt: { persistent: true, authorable: true, clock: 's' },
      diedAt: { persistent: true, clock: 's' },
      bornStature: { persistent: true, authorable: true, runtimeState: true },
      bornFoot: { persistent: true, authorable: true, runtimeState: true },
      bornLine: { persistent: true, runtimeState: true },
      lifecycleState: { persistent: true, runtimeState: true },
      sex: { persistent: true, authorable: true },
    };

    /**
     * Path to the Species singleton this organism belongs to. Resolved
     * lazily on each getSpecies() call so HMR replacement is observed
     * immediately.
     */
    public _speciesPath: string | null = null;

    /**
     * ⭐⭐ **The birthday — a DATE, in game-seconds, and not a counter.**
     *
     * Age is `now − bornAt`, derived on read and stored nowhere. That is
     * not a micro-optimisation; it is what makes the whole question
     * behave:
     *
     *  - ⚠ **There is nothing to farm.** An accumulating counter rewards
     *    leaving a character logged in, or logged out, or simply
     *    existing — which is why the first cut needed an absence guard
     *    and a debate about whose clock stops. Arithmetic on a fixed date
     *    has no such question: you are as old as the world is, minus when
     *    you arrived, and no amount of parking changes the subtraction.
     *  - ⭐ **A long absence is a non-event**, so `reconcileAge` and its
     *    far-past guard are both gone. Nothing to integrate, nothing to
     *    drop, no stepped walk to bound.
     *  - ⭐ It is the same primitive the herdbook already uses for a head
     *    born into the record (`HeadOverlay.bornAt`), so a lamb and a
     *    person are old in one way.
     *
     * `0` means unknown — a fixture, or a body nobody dated.
     */
    public bornAt: number = 0;

    /**
     * Game-seconds this organism died, or `0` while it lives.
     *
     * ⭐ **The dead do not get older**, which a counter got right by
     * skipping and a derive has to get right by remembering: a corpse's
     * age is the age it died at, which is exactly what a forensic read of
     * one is asking. Stamped by {@link setLifecycleState}, so every path
     * into `dead` records it without a second call to forget.
     */
    public diedAt: number = 0;

    /**
     * ⭐ A height and a foot somebody STATED, metres — an author's row for a
     * person they measured, or a staged body. `null` (nearly everyone) = the
     * body's own, inherited and derived on every read ({@link bornMeasure});
     * a derived size is never written here.
     */
    public bornStature: number | null = null;
    public bornFoot: number | null = null;

    /**
     * ⭐ The line of a place's `cast:` this copy was staged for, stamped as it
     * is minted — what tells two copies of one row apart, so each is born
     * itself. It is kept with a body that is kept (a stray that followed
     * somebody home is still the animal it was).
     */
    public bornLine: string = '';

    public getBornLine(): string { return this.bornLine; }
    @CallSecurity(ItsRowAndRecord)
    public setBornLine(line: string): void { this.bornLine = line; }

    @CallSecurity(ItsRowAndRecord)
    public setBornStature(value: number | null): void {
      this.bornStature = statedLength('setBornStature', value);
    }
    @CallSecurity(ItsRowAndRecord)
    public setBornFoot(value: number | null): void {
      this.bornFoot = statedLength('setBornFoot', value);
    }

    public bornKey(): string {
      const who = (this as unknown as Stuff).getIdentityPath() ?? '';
      return this.bornLine && !this.hasOwnIdentity() ? `${who}|${this.bornLine}` : who;
    }

    /**
     * Is this body somebody by its path alone — a minted identity?
     *
     * @hook A person there is one of (`Cast`) is, by the row's own path.
     */
    protected hasOwnIdentity(): boolean {
      const self = this as unknown as Stuff;
      return self.getIdentityPath() !== self.getTemplatePath();
    }

    public bodyHeritage(): BodyHeritage | null {
      return null;
    }

    public bornMeasure(locus: BodyLocus, body: Body | null = locus === 'foot' ? this.getBody() : null): number | null {
      // A body that stands on hooves has no foot to measure.
      if (locus === 'foot' && body !== null && body.hoofKind() !== null) return null;
      const height = this.bornStature;
      const stated = locus === 'stature' ? height : this.bornFoot;
      if (stated !== null) return stated;
      let kept = this.drawn;
      const [species, line] = [this._speciesPath, this.bornLine];
      if (kept === null || !kept.by.isCurrent() || kept.species !== species || kept.line !== line || kept.height !== height) {
        const by = this.getSpecies()?.getMeasures() ?? null;
        const [stature, foot] = [this.inheritanceOf('stature', by), this.inheritanceOf('foot', by)];
        kept = by && stature && foot ? { by, species, line, height, stature: stature.value(), foot: foot.value() } : null;
        this.drawn = kept;
      }
      return kept?.[locus] ?? null;
    }

    /**
     * What this body drew, kept for its life: the draw is the same every time
     * and is read on every reckoning of heat. Never stored. It holds while the
     * body is of the species, line and stated height it was drawn by, and its
     * kind measures as it did ({@link KindMeasures.retire}); who the body IS
     * was settled as it was minted.
     */
    private drawn: ({
      readonly by: KindMeasures;
      readonly species: string | null;
      readonly line: string;
      /** The height it was stated to have, which its foot goes with. */
      readonly height: number | null;
    } & Readonly<Record<BodyLocus, number>>) | null = null;

    public bornScore(locus: BodyLocus): number | null {
      if (!MixinApi.hasPhysiology(this.getSpecies())) return null;
      const value = this.bornMeasure(locus);
      return value === null ? null : (this.inheritanceOf(locus, this.getSpecies()?.getMeasures() ?? null)?.scoreOf(value) ?? null);
    }

    /** The derivation behind {@link bornMeasure}; `null` for a kind with no size to read. */
    private inheritanceOf(locus: BodyLocus, by: KindMeasures | null): Inheritance | null {
      if (by === null || !(by.stature.mean > 0)) return null;
      const key = this.bornLine || this.hasOwnIdentity() ? this.bornKey() : null;
      const heritage = this.bodyHeritage();
      const stature = new Inheritance('stature', by.stature, key, heritage);
      if (locus === 'stature') return stature;
      return new Inheritance('foot', by.foot, key, heritage, {
        of: stature,
        value: this.bornStature ?? stature.value(),
        correlation: by.foot.withStature,
      });
    }

    /**
     * Current lifecycle state — one of the species' valid set
     * (`'alive'`, `'dead'`, `'undead'`, `'powered'`, `'unpowered'`,
     * `'destroyed'`). Initial value lives on the leaf template's
     * `data` per slate. Empty default keeps unhydrated test fixtures
     * trivially constructable.
     *
     * **This field IS persisted** — it is declared in `persistentFields`
     * above, so `PersistableApi.capture` writes it and `materialize`
     * restores it. (It formerly carried an `@runtimeState` tag, which is a
     * doc marker only and filters nothing; the tag read as a promise the
     * persistence layer never made.)
     *
     * The consequence a persistence host must respect: **a player body must
     * never let `'dead'` round-trip.** A restored dead body cannot act —
     * `requiresAnimate` refuses every verb — and the state is itself
     * persisted, so the next login restores it again, forever. A host that
     * can die records its death on its *identity* instead (see
     * `Avatar.mortalArc` and `lib/mortality/MortalArc.ts`), which always has
     * a way back. Non-player organisms are unaffected: a dead plant or beast
     * legitimately persists as dead, because nothing is waiting to re-enter
     * it.
     *
     * Reading it: a survival driver asking "should I run?" wants
     * `isLivingBody()`, which is neither `isAlive()` nor `!isDead()` — see
     * that predicate for why both of the obvious spellings are wrong.
     */
    public lifecycleState: string = '';

    public getSpecies(): Species | null {
      if (!this._speciesPath) return null;
      return StuffApi.findByTemplatePath<Species>(this._speciesPath) ?? null;
    }

    public getBody(): Body | null {
      const species = this.getSpecies();
      // Its sex and age are asked for only where some of its kind are shaped by them.
      return species?.bodyFor(species.shapesBodies() ? this.getVariant() : undefined) ?? null;
    }

    public getVariant(): BodyVariant {
      const sex = this.getSex();
      const stage = this.getLifeStage();
      return this.isNeutered(sex) ? { sex, stage, neutered: true } : { sex, stage };
    }

    /**
     * ⭐ Neutered is DERIVED (D8): a male whose gonads came off before he
     * was mature — a steer, an ox. Castration is an operation that takes a
     * part; nothing writes a flag. A bull cut late stays a bull in his ways.
     */
    private isNeutered(sex: string | null): boolean {
      if (sex !== 'male') return false;
      const self = this as unknown as Stuff;
      if (!MixinApi.isVitals(self)) return false;
      const at = self.partLostAt(NEUTERING_PART);
      if (at === null) return false;
      const mature = this.getSpecies()?.getAgeCurve()?.matureAt;
      return !(typeof mature === 'number' && mature > 0) || at < mature;
    }

    public getCommonNames(): readonly string[] {
      return this.getSpecies()?.getCommonNames(this.getVariant()) ?? [];
    }

    public rungFor(viewer: Stuff): RungRead | null {
      return StuffBase._recognitionFace()?.rungOf(viewer, this as unknown as Stuff) ?? null;
    }

    /**
     * ⭐ The naming ladder's kind rung for a body (the `Stuff.kindPhrase`
     * hook): with a `viewer`, the rung of the tree that viewer can tell it
     * to (*a troll*, *something like a cat*); with none (a log, a
     * snapshot) — or a read that names nothing — its species' common name.
     * (The face directly — not `this.rungFor`, one gate fewer per name.)
     */
    public kindPhrase(viewer?: Stuff): NounPhrase | null {
      const read = viewer !== undefined
        ? (StuffBase._recognitionFace()?.rungOf(viewer, this as unknown as Stuff) ?? null)
        : null;
      if (read) return read.phrase;
      const common = this.getCommonNames()[0];
      return common ? GrammarApi.phrase(common, 'indefinite') : null;
    }

    /**
     * What nothing names (the `Stuff.unnamedPhrase` hook): an animal its
     * floor (*some small animal*) — an animal never reads `someone`; a
     * person, or a body whose kind names no floor, `someone`.
     */
    public unnamedPhrase(): NounPhrase {
      return StuffBase._recognitionFace()?.floorOf(this as unknown as Stuff) ?? GrammarApi.properPhrase(UNNAMED_PERSON);
    }

    public getSpeciesPath(): string | null {
      return this._speciesPath;
    }

    public isPerson(): boolean {
      const species = this.getSpecies();
      // ⭐⭐ FAILS CLOSED (the scan sweep, 2026-10-14; moved here from
      // `SpeciesLogic.isSentient`, species D5). A body that CITES a species
      // whose row is not resident is treated as a person — the cautious
      // branch (consent, blame, no cull) — never as a thing. It used to
      // answer false, which let a collie be butchered on a cold world. The
      // species is a constituent of the body, so it loads with it; this is
      // the belt. Only a body with no species at all is not.
      if (!species) return Boolean(this._speciesPath);
      return MixinApi.hasPersonhood(species);
    }

    public async ensureSpecies(): Promise<Species | null> {
      if (!this._speciesPath) return null;
      try {
        return await StuffApi.singleton<Species>(this._speciesPath);
      } catch {
        // No such row in this world: the body stays unplanned.
        return null;
      }
    }

    public setSpecies(value: Species | null): void {
      this._speciesPath = value?.getTemplatePath() ?? null;
    }

    public getBornAt(): number { return this.bornAt; }
    public setBornAt(value: number): void {
      // ⚠ Zero alone is "no birthday": a body may be born BEFORE the world's
      // clock began (a negative stamp) — a three-year-old ox in a world a
      // week old.
      this.bornAt = Number.isFinite(value) ? value : 0;
    }

    public getDiedAt(): number { return this.diedAt; }

    /**
     * Age in **game days** — derived, never stored.
     *
     * ⭐ Days rather than years because the curve is authored in days and
     * a lamb's whole juvenile period is shorter than a year: years would
     * round the interesting part of every ruminant's life to zero.
     *
     * ⚠ A body with no birthday reads `0` rather than guessing. Unknown
     * is a real answer.
     */
    public getAgeDays(): number {
      if (this.bornAt === 0) return 0;
      const end = this.diedAt > 0 ? this.diedAt : nowSeconds();
      if (end <= 0) return 0;
      return Math.max(0, (end - this.bornAt) / SECONDS_PER_GAME_DAY);
    }

    public getAge(): number { return this.getAgeDays(); }

    /**
     * Set the age directly, in game days — sugar that back-dates the
     * birthday. ⚠ Kept because *"this animal is about four hundred days
     * old"* is how a herd is founded and how a fixture is written; the
     * stored fact is still the date.
     */
    public setAge(value: number): void {
      const now = nowSeconds();
      if (now <= 0) return;
      const at = now - Math.max(0, value) * SECONDS_PER_GAME_DAY;
      this.bornAt = at === 0 ? -1 : at;
    }

    /**
     * The species' life stage at this age, or `null`.
     *
     * ⚠⚠ **`null` for a body somebody PLAYS, always — and that is the
     * whole of the player/NPC split.**
     *
     * A player and an innkeeper can be the same species row, so the
     * curve cannot be what tells them apart. What tells them apart is
     * that **we do not model a player character's biological arc**: their
     * age is seniority, a thing to say out loud, and it must never become
     * an input to a capability. If it did, the reward for leaving a
     * character parked would be real, and that is the one outcome this
     * design exists to refuse.
     *
     * ⭐ The number stays readable — `getAgeDays()` answers for anybody,
     * because a birthday is worth celebrating. It is the CONSEQUENCE
     * that stops here.
     *
     * For everyone else the ordinary rule holds: `null` also means the
     * species has no authored curve, which is *this species does not age
     * in this game* rather than *it ages instantly*.
     */
    public getLifeStage(): LifeStage | null {
      if (MixinApi.isHasInteractive(this as unknown as Stuff)) return null;
      const species = this.getSpecies();
      if (!species) return null;
      return species.lifeStageAt(this.getAgeDays());
    }

    /**
     * Past breeding age onset. ⚠ Includes `senescent`: an animal at the
     * end of its life is still mature — the stage says it is old, not
     * that it has reverted to a juvenile.
     */
    public isMature(): boolean {
      const stage = this.getLifeStage();
      return stage === 'adult' || stage === 'aged' || stage === 'senescent';
    }

    /**
     * ⭐⭐ **Death of old age — never for a person.**
     *
     * Three conditions, all of which must hold: the body reads
     * `senescent`, its kind is **not a people**, and it has passed
     * `lifespanMax`. ⚠ The sentience test is not decoration — it is
     * precisely the boundary `race.md` drew when it decided lifespans
     * would not bite. The reservation was about the **succession
     * problem** for named *persons*: what happens to a character's
     * offices, titles, contracts and chronicle when the clock kills
     * them. None of that is a question about a cat. So this satisfies
     * the requirement inside the boundary rather than against it, and
     * persons stay exactly as reserved as they were.
     *
     * ⚠ Nothing calls this on a schedule. It is driven by a beat that
     * already runs for the host (the `feeds` brain in this build), which
     * keeps the cost with whatever is already paying attention — and
     * means an animal nobody has any beat for simply does not age out.
     */
    public reconcileSenescence(): void {
      const self = this as unknown as Stuff;
      if (this.getLifecycleState() === 'dead') return;
      if (this.getLifeStage() !== 'senescent') return;
      const species = this.getSpecies();
      if (!species || this.isPerson()) return;
      const span = species.getLifespanMax();
      if (span <= 0) return;
      if (this.getAgeDays() < span * 365) return;
      void ConditionApi.die(self, 'old age');
    }

    public getLifecycleState(): string { return this.lifecycleState; }

    /**
     * ⚠ Stamps {@link diedAt} on the way into `dead`, so a corpse's age
     * freezes at the age it died. Every path into death goes through
     * here, which is why the stamp lives on the setter rather than in
     * the one caller that remembered.
     */
    public setLifecycleState(value: string): void {
      if (value === 'dead' && this.lifecycleState !== 'dead' && this.diedAt === 0) {
        this.diedAt = nowSeconds();
      }
      this.lifecycleState = value;
    }

    /* Lifecycle predicates — object-owned sugar over `lifecycleState`
     * (the `destroyed` state has no predicate here: `isDestroyed` is
     * Stuff's own lifecycle method; compare `getLifecycleState()`
     * directly for the organism-state reading). */
    public isAlive(): boolean { return this.lifecycleState === 'alive'; }
    public isDead(): boolean { return this.lifecycleState === 'dead'; }

    /**
     * Does this body run **living processes** — metabolism, respiration,
     * thermoregulation? The question every survival driver actually asks.
     *
     * It is deliberately neither of the two obvious spellings:
     *
     * - **not `!isDead()`** — `undead` is animate without being alive, so a
     *   shade would starve, suffocate, and freeze. That was the bug this
     *   predicate exists to prevent.
     * - **not `isAlive()`** — `lifecycleState` defaults to the empty string,
     *   and an unhydrated body (a fixture, a partially-constructed clone)
     *   carries it. The drivers have always treated unset as living, and
     *   flipping that silently switches metabolism off for anything whose
     *   state was never authored.
     *
     * So: everything runs living processes except the two states that
     * explicitly mean it does not.
     */
    public isLivingBody(): boolean {
      return this.lifecycleState !== 'dead' && this.lifecycleState !== 'undead';
    }
    public isUndead(): boolean { return this.lifecycleState === 'undead'; }

    /** @hook See {@link Organism.slaughterRefusal}. */
    public async slaughterRefusal(by: Stuff): Promise<SlaughterRefusal | null> {
      // who is acting must be who is named (call-security pass D5)
      AccessApi.requireActor(by);
      const self = this as unknown as Stuff & Organism;
      if (!this.isAlive()) return 'not-an-animal';
      // ⚠ Warm the species before asking it anything: `isPerson` fails
      // closed on a cold species, so an unwarmed animal would be refused
      // as a person rather than slaughtered.
      await SpeciesApi.preloadAnatomy(self);
      const species = this.getSpecies();
      if (!species) return 'unidentified-species';
      if (this.isPerson()) return 'sentient';
      // ⭐⭐ A name arrives only when a player gives one to an animal that
      // chose to follow them — so this always fires on the dog called Moss.
      if (MixinApi.isNamed(self) && (self.getName() ?? '') !== '') return 'named-animal';
      // ⭐ An empty yield is authored: nothing here worth the killing.
      // ⭐ D5: what comes off derives from the body — nothing named, nothing to take.
      if ((this.getBody()?.yieldLines().length ?? 0) === 0) return 'no-yield';
      return null;
    }

    /** @hook See {@link Organism.slaughter}. */
    public async slaughter(by: Stuff): Promise<{ recordFailed: string | null }> {
      const self = this as unknown as Stuff;
      // ⭐ (cleanliness D6) The kill bloodies the one who makes it — with
      // this body's blood, read while it still has a body.
      if (MixinApi.isHygienic(by)) {
        by.soilFrom(
          [
            { kind: '/platform/dirt/blood', amount: 0.4, where: 'hands' },
            { kind: '/platform/dirt/blood', amount: 0.3, where: 'apron' },
            { kind: '/platform/dirt/blood', amount: 0.2, where: 'floor' },
          ],
          self,
        );
      }
      await ConditionApi.die(self as Stuff & Organism, 'slaughtered');
      return { recordFailed: null };
    }
    public isPowered(): boolean { return this.lifecycleState === 'powered'; }

    /**
     * ⭐ A made body (sanitation W10b): one whose lifecycle is a machine's —
     * `powered`, `unpowered` or `destroyed`, the states a kind like the
     * constructed people declares in its `lifecycleStates` (its row:
     * *power-state-shaped rather than alive/dead*). Such a body eats and
     * drinks nothing and keeps no heat of its own: metabolism spends no food
     * or water on it, and thermal regulation lets its core drift to the air
     * with no shiver, no sweat and no thermal harm. It is still a living
     * body in every other sense — it tires, recovers, acts and can be harmed.
     */
    public isMadeBody(): boolean {
      return MADE_LIFECYCLE_STATES.includes(this.lifecycleState);
    }

    /** The host's biological sex, or `null` when it has none. */
    public sex: string | null = null;

    public getSex(): string | null {
      return this.sex;
    }

    public setSex(value: string | null): void {
      if (value === null) {
        this.sex = null;
        return;
      }
      const valid = this.getValidSexSet();
      if (valid.length === 0) {
        throw new Error(
          `Organism.setSex: species' sex-determination system rejects all sex values; ` +
            `cannot set '${value}'.`
        );
      }
      if (!valid.includes(value)) {
        throw new Error(
          `Organism.setSex: '${value}' not in valid set ` +
            `[${valid.join(', ')}] for species' sex-determination system.`
        );
      }
      this.sex = value;
    }

    /**
     * The legal sex values for this host's species. Empty when the
     * species is unset or its system is `'none'` — the setter then
     * rejects everything, which is how a plant stays sexless.
     */
    public getValidSexSet(): readonly string[] {
      const species = this.getSpecies();
      if (!species) return [];
      return SEXES_BY_SYSTEM[species.getSexDeterminationSystem()] ?? [];
    }
  }
  return OrganismMixin;
}

/**
 * Game-seconds now, or `0` before there is a world clock (fixtures,
 * pre-boot). ⚠ `0` reads as *unknown age*, never as *newborn*.
 */
function nowSeconds(): number {
  if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) return 0;
  return WorldClockApi.getNow().rawValue();
}

/** A stated measure: a length in metres, or `null` for none. */
function statedLength(method: string, value: number | null): number | null {
  if (value !== null && !(Number.isFinite(value) && value > 0)) {
    throw new RangeError(`Organism.${method}: must be a length in metres or null, got ${value}`);
  }
  return value;
}
