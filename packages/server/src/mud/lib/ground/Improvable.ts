/**
 * ImprovableMixin — **land is a maintained state, not a permanent one**
 * (D54, D57, D58).
 *
 * The first draft of this build made `plot` produce ready-to-use ground,
 * which is the Stardew model where the farm is already a farm. Real
 * ground has a lifecycle and the build owes all of it:
 *
 * > **ground → claim → clear → treat → establish → maintain → *revert*.**
 *
 * `plot` is step two. **Reclamation** sits between owning ground and
 * planting on it; **maintenance** sits between being a field and staying
 * one.
 *
 * ## Three axes, and they are genuinely independent (D57)
 *
 * | axis | who decides | where it lives |
 * |---|---|---|
 * | **permission** — may anything be grown here at all? | the polity | `LandUse`, on the parcel |
 * | **capability** — what is this ground made of? | the world | `GroundCharacter`, seeded |
 * | **improvement** — what has been DONE to it? | the holder | **here** |
 *
 * All three must be satisfied, and none substitutes for another. The
 * consequence that matters most: ⭐ **authored content ships land at any
 * point on the improvement axis**, so raw wilderness, a working farm and
 * a derelict one are the same object at three settings rather than three
 * kinds of thing.
 *
 * ## ⭐⭐ Improvement is capital formation, and it reverts
 *
 * Converting labour into a durable asset is the most tangible instance of
 * capital anyone will meet — and D58's decay is what stops it being a
 * one-way ratchet. Stop cutting the drains and the field goes wet; stop
 * grubbing and the scrub comes back. That gives upkeep something to be
 * other than an HP bar, and it puts **abandoned, reverted farms in the
 * world as real places** — cheap because somebody stopped, and worth
 * buying if you will do the work. That is the smallholder's actual path,
 * and it is a better start than a tidy empty plot.
 *
 * ⚠ It is also D45's **slope, not a cliff**: reversion accrues in your
 * absence, so it must never be catastrophic. A neglected field goes back
 * toward rough at a few percent a game-week; it does not vanish, and no
 * amount of absence destroys the title.
 *
 * ## ⭐ And the cost is the GROUND's (D55)
 *
 * Each job's *requirement* comes from
 * `GroundCharacter.improvementCost`, so stony ground costs stone-picking,
 * wet ground costs ditching and sour ground costs lime — and two plots of
 * different character demand measurably different work to reach the same
 * state. The player pays the difference in **labour** rather than reading
 * it off a yield modifier, which is the whole of D55.
 *
 * ## ⭐⭐ Why this is the KERNEL's, and not farming's
 *
 * You ditch a road, a yard and a quarry. Improvement acts on **ground**,
 * and ground's derived half is already the kernel's — so farming is
 * improvement's **first consumer** and not its owner. The extraction build
 * is the second: a turbary is drained exactly the way a wet field is, and
 * draining one destroys the fuel while making the best arable ground there
 * is, which is the choice with no dominant option that peat exists to
 * carry.
 *
 * ⭐ **The bill is a HOST HOOK, and that is what makes the promotion
 * possible at all.** The kernel must not import a seeded model out of a
 * pack, so it does not ask *what is this ground's character* — it asks the
 * ground *what do you owe*, and the host answers however it likes. A
 * `Field` answers from farming's `GroundCharacter.improvementCost`; a
 * `Turbary` answers from its own peat. Two more hooks follow the same rule:
 * how heavy the work is here, and what comes up out of it — because a
 * kernel controller must not know what marl is.
 *
 * See [docs/subsystems/soil.md] and [docs/subsystems/smallholding.md].
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import { Mixins } from '../mixin';
import { StuffApi } from '../../api/stuff';
import { MixinApi } from '../../api/mixin';
import { WorldClockApi } from '../../api/worldclock';
import { TemplatePaths } from '../paths';
import type { Stuff } from '../stuff/Stuff';

const SECONDS_PER_GAME_DAY = 86_400;

/**
 * ⭐⭐ **What a piece of ground owes in labour**, job by job, in one
 * currency.
 *
 * Every figure is *units of work*, the same units `bankWork` banks — so
 * two plots of different character demand measurably different work to
 * reach the same state, and the player pays the difference in **labour**
 * rather than reading it off a yield modifier.
 *
 * ⚠ It lives here rather than beside the model that computes it, because
 * the kernel cannot import from a pack and the hook that answers with one
 * of these is the kernel's. A pack's seeded model *produces* a bill; the
 * shape of a bill is substrate.
 */
export interface ImprovementCost {
  /** Clearing scrub and wood — the heaviest, and where injury lives. */
  clearing: number;
  /** Picking stone. ⭐ Its output is the wall. */
  stonePicking: number;
  /** Ditching and field drains — you move the water, not the soil. */
  draining: number;
  /** Lime, to bring sour ground up. */
  liming: number;
  /** Terracing, or a refusal. */
  terracing: number;
  /** The sum — one number for *"how much work is this ground?"*. */
  total: number;
}

/**
 * The jobs reclamation is made of — a CLOSED, ordinal vocabulary.
 *
 * ⚠ `terracing` is deliberately absent as a job even though
 * `improvementCost` prices it. Steep ground is not terraced in this
 * build; it simply costs more to grub and never comes fully into heart,
 * which is honest (most steep ground never was terraced either) and
 * costs no verb.
 */
/**
 * The material tag a liming agent carries. ⭐ An open vocabulary, like every
 * material tag: marl and quicklime both answer it, and a pack that ships a
 * third sweetener needs no kernel edit.
 */
const LIMING_TAG = 'liming';

export const IMPROVEMENT_JOBS = ['clearing', 'draining', 'liming'] as const;

export type ImprovementJob = (typeof IMPROVEMENT_JOBS)[number];

/**
 * ⭐⭐ **The bands, and they are PERCEPTS** (D86). A band says what the
 * ground looks like; it never says a number in words. A reader who does
 * not know the figure can still tell these four apart, which is the half
 * of the contract a compiler cannot check.
 */
export const IMPROVEMENT_BANDS = ['rough', 'broken', 'worked', 'in-heart'] as const;

export type ImprovementBand = (typeof IMPROVEMENT_BANDS)[number];

/**
 * Exhaustive by construction: a fifth band cannot be added without
 * writing its sentence.
 */
const BAND_PHRASE: Readonly<Record<ImprovementBand, string>> = {
  rough: 'rough ground — thorn, bramble and whatever else got here first',
  broken: 'broken ground, turned once and still full of root and stone',
  worked: 'worked ground, in decent tilth and clean enough to sow',
  'in-heart': 'ground in good heart — deep, clean and level, and it took somebody years',
};

/**
 * ⭐ The cause line, read SEPARATELY from the band (D86, and the shape
 * `Growing.CAUSE_PHRASE` already ships): the band says what it looks
 * like, this says what is still owed on it. Two clauses, and the player
 * does the diagnosis.
 */
const OWING_PHRASE: Readonly<Record<ImprovementJob, string>> = {
  clearing: 'there is scrub on it yet',
  draining: 'the water has nowhere to go',
  liming: 'it is sour',
};

/**
 * How fast each job reverts when nobody maintains it, as a fraction of
 * the requirement per **game day**.
 *
 * ⭐ The ordering is the lesson and it is real: **scrub comes back
 * fastest**, drains silt up over years, and lime leaches slowest of all.
 * So a field left alone reads as *wild again* long before it reads as
 * *sour again*, which is exactly what walking onto an abandoned farm
 * looks like.
 *
 * ⚠ Stated per GAME day (D89). At the shipped scale a game day is two
 * real hours, so clearing at 0.004/game-day is a full reversion in about
 * 250 game days — a bit under nine real days of total neglect. Slow
 * enough to be a slope; fast enough that a derelict farm exists.
 */
/**
 * Progress at which a job counts as done (see `Improvable.isComplete`).
 * Clearing at its reversion rate falls below it after about twelve game
 * days of nobody keeping the ground — a light going-over again.
 */
export const IMPROVEMENT_DONE_AT = 0.95;

const REVERT_PER_GAME_DAY: Readonly<Record<ImprovementJob, number>> = {
  clearing: 0.004,
  draining: 0.0012,
  liming: 0.0006,
};

/** The method surface reclamation speaks. */
export interface Improvable {
  /** Labour banked against one job, in the same units its cost is in. */
  workDoneOn(job: ImprovementJob): number;
  /** Bank labour against a job. Returns the progress fraction after. */
  bankWork(job: ImprovementJob, amount: number, cost: ImprovementCost): number;
  /** Progress on one job, `[0, 1]`, reconciled. */
  progressOn(job: ImprovementJob, cost: ImprovementCost): number;
  /**
   * ⭐ Whether a job is DONE — progress at or above
   * {@link IMPROVEMENT_DONE_AT}, not exactly 1. Reversion is a fraction of
   * the work per game day, so finished work reads 0.9999 a few game
   * minutes later: "cleared" read as `>= 1` was true for an instant and
   * then never again, and every refusal that asked it (`plow`, `grub`,
   * `ditch`, `lime`) let the job be finished over and over (cover build).
   */
  isComplete(job: ImprovementJob, cost: ImprovementCost): boolean;
  /**
   * ⭐ Would `agent` sweeten this ground — is it MADE of something that
   * limes (the open `liming` material tag: marl, quicklime, spent ash)?
   */
  limesWith(agent: Stuff | null | undefined): boolean;
  /**
   * ⭐ One spreading of lime (controller-liquidity W8, C48): ONE dose of
   * `agent` is consumed — one piece off a stack, never the stack — and
   * `amount` of labour is banked against the liming. Returns the progress
   * after.
   */
  spreadLime(agent: Stuff, amount: number, cost: ImprovementCost): Promise<number>;
  /** Which jobs this ground still owes work on, worst first. */
  owing(cost: ImprovementCost): ImprovementJob[];
  /** The overall band — the coarse read (D86). */
  improvementBand(cost: ImprovementCost): ImprovementBand;
  /** What the band looks like, in words. */
  improvementPhrase(cost: ImprovementCost): string;
  /** Why it is not better than it is, or `null` when nothing is owed. */
  improvementCause(cost: ImprovementCost): string | null;
  /**
   * ⭐ **D54 — newly plotted ground is NOT plantable.** Clearing is the
   * gate, and it is the ONLY one: you can sow sour, wet ground and get a
   * bad crop, which is a lesson. You cannot sow a thicket.
   */
  isPlantable(cost: ImprovementCost): boolean;
  /** Reconcile reversion over elapsed game-time. Sync, read-triggered. */
  reconcileImprovement(): void;
  /**
   * @hook How fast `job` reverts on this ground right now, as a factor on
   * its rate in `[0, 1]` (`1` — the default — is ground nobody keeps).
   * ⭐ Use is upkeep: a field stocked or cropped does not scrub over,
   * because the stock and the crop are what keep the scrub down (cover
   * build). Read once per reversion window, at the read.
   */
  improvementReversion(job: ImprovementJob): number;

  // ───────────────────────── the host hooks ─────────────────────────

  /**
   * ⭐⭐ **What does this ground owe?** — the one question the kernel's
   * improvement acts ask, and the reason the mixin could leave the trade
   * that invented it.
   *
   * `null` means *this host has not said*, and the acts refuse in words
   * rather than treating silence as "nothing owed": a host that composes
   * the mixin and answers nothing is then **visibly** broken instead of
   * silently free, which is the failure mode this repo keeps paying for.
   *
   * @hook answered by the composing class. `Field` reads farming's seeded
   * `GroundCharacter`; `Turbary` reads its own peat.
   */
  improvementBill(): Promise<ImprovementCost | null>;

  /**
   * How much slower than ordinary this job is **on this ground** — a
   * multiplier on the act's duration, `1` by default.
   *
   * ⚠ A hook rather than a read of the bill, because the two are different
   * questions: the bill says *how many acts*, this says *how long each one
   * takes*. Steep stony ground is slow per swing AND wants many swings.
   *
   * @hook optional; the default is `1`.
   */
  improvementPace(job: ImprovementJob): number;

  /**
   * ⭐ **What comes up out of the work**, already placed. Stone off a
   * headland, marl out of a limy corner, heather off a moss — none of
   * which the kernel may know the name of.
   *
   * @hook optional; the default is nothing.
   */
  improvementSpoils(job: ImprovementJob): Promise<readonly Stuff[]>;
}

export function ImprovableMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  return class ImprovableMixin extends Base implements Improvable {
    static _mixinName: string = Mixins.Improvable;

    /**
     * ⭐⭐ **The reclamation acts are afforded by the GROUND, and this is
     * the only thing that makes them exist.**
     *
     * ⚠ A row's `commandContributions:` is dead silently — the affordance
     * is a STATIC ON A CLASS. Without this block `grub`, `ditch` and
     * `lime` parse as nothing at all: *"I don't understand 'grub'."* Two
     * builds in this repo shipped exactly that failure and only found it
     * by driving the world.
     *
     * `self` and `inventory` rather than `peers`: these acts belong to
     * the ground you are STANDING IN. Walking into a field lights them
     * up and walking out puts them away — which is also the honest
     * answer to *"why can't I grub in the street"*.
     *
     * ⭐ `plot` is deliberately NOT here. You plot ground that is not yet
     * a field, so a field cannot be what affords it; a spade is (see
     * `Spade`). The two halves of the ladder are afforded by the two
     * things that are actually present at each end of it.
     */
    static commandContributions = {
      // `inventory`: a location's occupants hear it. (`self` is read only off
      // a command giver, a shadow or an app — lint:self-contributions.)
      inventory: [
        'platform/cmd/ground/grub.yaml',
        'platform/cmd/ground/ditch.yaml',
        'platform/cmd/ground/lime.yaml',
      ],
    };

    static fieldMeta: FieldMeta = {
      // ⭐ Authorable, which is D57's consequence: wilderness, a working
      // farm and a derelict one are the same object at three settings.
      improvementWork: { persistent: true, authorable: true },
      improvementStamp: { persistent: true, clock: false }, // the ground keeps running
    };

    /** Labour banked per job. Absent = nothing done. */
    public improvementWork: Record<string, number> = {};

    /** Game-seconds stamp of the last reversion reconcile; `0` = never. */
    public improvementStamp = 0;

    /**
     * Reentry guard — reversion must never recurse.
     *
     * ⚠ `protected`, not `private`, and that is load-bearing. A mixin
     * returns `{ … } & TBase`, so a stack several factories deep
     * intersects the same class type with itself; TypeScript reduces an
     * intersection to **`never`** when a PRIVATE member appears in more
     * than one constituent. The failure lands in the composing file as
     * *"Base constructor return type 'never'"* with nothing pointing
     * back here — the second time this build has been bitten by a
     * `never` in a mixin stack, and the first was `_mixinName`.
     */
    protected _reverting = false;

    public workDoneOn(job: ImprovementJob): number {
      this.reconcileImprovement();
      return this.improvementWork[job] ?? 0;
    }

    public limesWith(agent: Stuff | null | undefined): boolean {
      if (!agent || !MixinApi.isTangible(agent)) return false;
      return agent.hasMaterialTag(LIMING_TAG);
    }

    public async spreadLime(agent: Stuff, amount: number, cost: ImprovementCost): Promise<number> {
      // The dose is consumed by the spreading, whatever it was: one lump of
      // a stack of six leaves five (it used to destruct all six).
      if (MixinApi.isStackable(agent) && agent.getQuantity() > 1) {
        agent.setQuantity(agent.getQuantity() - 1);
      } else if (!agent.isDestroyed()) {
        await StuffApi.destruct(agent);
      }
      return this.bankWork('liming', amount, cost);
    }

    public bankWork(job: ImprovementJob, amount: number, cost: ImprovementCost): number {
      if (!Number.isFinite(amount) || amount <= 0) return this.progressOn(job, cost);
      this.reconcileImprovement();
      const required = requiredForImprovement(job, cost);
      const done = Math.min(required, (this.improvementWork[job] ?? 0) + amount);
      this.improvementWork = { ...this.improvementWork, [job]: done };
      return required <= 0 ? 1 : done / required;
    }

    public progressOn(job: ImprovementJob, cost: ImprovementCost): number {
      this.reconcileImprovement();
      const required = requiredForImprovement(job, cost);
      // ⭐ Ground that owes nothing is finished by definition. Sweet
      // ground needs no lime, and reporting it as 0% limed would be a
      // gauge telling the truth about a number and lying about the world.
      if (required <= 0) return 1;
      return clamp01((this.improvementWork[job] ?? 0) / required);
    }

    public owing(cost: ImprovementCost): ImprovementJob[] {
      return IMPROVEMENT_JOBS.filter((j) => !this.isComplete(j, cost)).sort(
        (a, b) => this.progressOn(a, cost) - this.progressOn(b, cost),
      );
    }

    public improvementBand(cost: ImprovementCost): ImprovementBand {
      const mean =
        IMPROVEMENT_JOBS.reduce((n, j) => n + this.progressOn(j, cost), 0) /
        IMPROVEMENT_JOBS.length;
      // ⚠ The weakest link, not the mean, decides the bottom two bands:
      // ground with beautiful drains and a thicket on it is rough.
      const worst = Math.min(...IMPROVEMENT_JOBS.map((j) => this.progressOn(j, cost)));
      if (worst < 0.35) return 'rough';
      if (worst < 0.8) return 'broken';
      return mean >= 0.995 ? 'in-heart' : 'worked';
    }

    public improvementPhrase(cost: ImprovementCost): string {
      return BAND_PHRASE[this.improvementBand(cost)];
    }

    public improvementCause(cost: ImprovementCost): string | null {
      const worst = this.owing(cost)[0];
      return worst ? OWING_PHRASE[worst] : null;
    }

    public isPlantable(cost: ImprovementCost): boolean {
      return this.isComplete('clearing', cost);
    }

    public isComplete(job: ImprovementJob, cost: ImprovementCost): boolean {
      return this.progressOn(job, cost) >= IMPROVEMENT_DONE_AT;
    }

    // ───────────────────── the host hooks (defaults) ─────────────────────

    /** @hook — see {@link Improvable.improvementBill}. */
    public async improvementBill(): Promise<ImprovementCost | null> {
      return null;
    }

    /** @hook — see {@link Improvable.improvementPace}. */
    public improvementPace(_job: ImprovementJob): number {
      return 1;
    }

    /** @hook — see {@link Improvable.improvementSpoils}. */
    public async improvementSpoils(
      _job: ImprovementJob,
    ): Promise<readonly Stuff[]> {
      return [];
    }

    /** See {@link Improvable.improvementReversion}. */
    public improvementReversion(_job: ImprovementJob): number {
      return 1;
    }

    /**
     * Integrate reversion over elapsed game-time (D58).
     *
     * ⚠ **No far-past guard**, deliberately. The family clock's guard is
     * for the INHABITED BODY alone; land reverts over the whole absence,
     * which is the entire point — a farm you left for a real month has
     * gone back, and that is how a derelict holding gets into the world.
     */
    public reconcileImprovement(): void {
      if (this._reverting) return;
      const nowS = nowSeconds();
      if (nowS === null) return;
      if (this.improvementStamp === 0) {
        this.improvementStamp = nowS;
        return;
      }
      const elapsed = nowS - this.improvementStamp;
      if (elapsed <= 0) {
        this.improvementStamp = nowS;
        return;
      }
      this._reverting = true;
      try {
        const days = elapsed / SECONDS_PER_GAME_DAY;
        const next: Record<string, number> = { ...this.improvementWork };
        for (const job of IMPROVEMENT_JOBS) {
          const done = next[job] ?? 0;
          if (done <= 0) continue;
          // Reversion is a fraction of the REQUIREMENT per day, and the
          // requirement is the ground's — so hard ground reverts in the
          // same *proportion* as easy ground, which is what makes the
          // band comparable across two different fields.
          const kept = clamp01(this.improvementReversion(job));
          next[job] = Math.max(0, done * (1 - REVERT_PER_GAME_DAY[job] * kept * days));
        }
        this.improvementWork = next;
        this.improvementStamp = nowS;
      } finally {
        this._reverting = false;
      }
    }
  };
}

/** The labour one job requires on this ground — the ground's own price. */
function requiredForImprovement(job: ImprovementJob, cost: ImprovementCost): number {
  switch (job) {
    case 'clearing':
      return cost.clearing + cost.stonePicking;
    case 'draining':
      return cost.draining;
    case 'liming':
      return cost.liming;
  }
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Game-seconds now, or null when no world clock (pre-boot / tests). */
function nowSeconds(): number | null {
  if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) return null;
  return WorldClockApi.getNow().rawValue();
}
