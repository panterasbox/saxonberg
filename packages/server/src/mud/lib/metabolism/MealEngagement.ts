/**
 * MealEngagement — ⭐ **a meal: a helping eaten a bite at a time, sitting
 * down** (food-and-drink D47–D50).
 *
 * It holds the `hands` and nothing else, so you may talk, look about, drink and
 * season it while it lasts, and it never stands in anybody's way: whatever the
 * same hands start next takes them (`replaceableBy: 'any'`), as does a fight
 * (`DiningMixin.onSessionEntered`), standing up (`posture-changed`), walking
 * off, sleep, `cancel` and a reboot. What is left is left where it is.
 *
 * ⭐ Every ending is said here, once, and the room hears exactly two lines: that
 * somebody sat down to it, and that they finished or left it. Never a bite.
 *
 * The first bite goes down as they sit to it (`EatingMixin.eat` takes it), the
 * last as it finishes, and the rest at even intervals between. Each looks first
 * at whether there is still any, whether it is still in reach, and whether
 * there is room: somebody who fills up partway stops there.
 *
 * ⚠ It is not work: it names no `exercise` and no `effortW`.
 */

import type { AbortReason } from '@saxonberg/types';
import type { Stuff } from '../stuff/Stuff';
import type { Engaged, EngagementSlot } from '../activity/Engaged';
import type { DurativeActivity, ScheduledEmission } from '../../api/scheduler';
import type { Metabolic } from './Metabolic';
import type { Helping } from './Helping';
import { SchedulerApi } from '../../api/scheduler';
import { MixinApi } from '../../api/mixin';
import { MessageApi } from '../../api/message';
import { PerceptionApi } from '../../api/perception';
import { Mml } from '../../api/mml';

/** What `cancel` takes, and what a body asks of itself. */
export const MEAL_TYPE = 'eating' as const;
const MEAL_SLOTS: readonly EngagementSlot[] = ['hands'];
const TOPIC = 'act.deed';

/** How a meal ended: all of it, some left, no room for more, or none left to eat. */
export type MealEnd = 'finished' | 'left' | 'full' | 'gone';

export interface MealOptions {
  actor: Stuff & Engaged & Metabolic;
  helping: Helping;
  /** Game milliseconds, start to finish. */
  durationMs: number;
  /** What the eater makes of it afterward: the mark on the food, the company. */
  onOver: (how: MealEnd) => Promise<void>;
}

export class MealEngagement implements DurativeActivity {
  engagementId = '';
  readonly type = MEAL_TYPE;
  readonly actor: Stuff & Engaged & Metabolic;
  startedAt = 0;
  readonly slots: ReadonlySet<EngagementSlot> = new Set(MEAL_SLOTS);
  readonly saysItsEnd = true;
  readonly interruptibleBy: ReadonlySet<AbortReason> = new Set<AbortReason>([
    'posture-changed',
    'preconditions-changed',
  ]);
  readonly cancelable = true;
  readonly duration: number;
  readonly replaceableBy = 'any' as const;
  readonly emissions: readonly ScheduledEmission[];
  readonly helping: Helping;

  private readonly bites: number;
  private readonly onOver: (how: MealEnd) => Promise<void>;
  private readonly place: Stuff | null;
  /** Gone down so far; the first is the eater's own, as they sit to it. */
  private taken = 1;
  /** What stopped it before the last bite. */
  private stopped: MealEnd | null = null;

  constructor(opts: MealOptions) {
    this.actor = opts.actor;
    this.helping = opts.helping;
    this.duration = opts.durationMs;
    this.onOver = opts.onOver;
    this.bites = opts.helping.bites();
    this.place = placeOf(opts.actor);
    this.emissions = [{ intervalMs: opts.durationMs / (this.bites - 1), event: () => this.bite() }];
  }

  onStart(): void {
    this.startedAt = Date.now();
  }

  /** One in the middle. The last is the finish's, whichever timer comes first. */
  private bite(): void {
    if (this.taken >= this.bites - 1) return;
    this.stopped = this.whyStop();
    if (this.stopped !== null) {
      SchedulerApi.complete(this);
      return;
    }
    this.taken += 1;
    this.helping.swallow(this.actor, 1 / this.bites, false).catch(reportBite);
  }

  /** Why there is no next bite, or `null`. */
  private whyStop(): MealEnd | null {
    const eater = this.actor;
    if (eater.isDestroyed() || placeOf(eater) !== this.place) return 'left';
    if (MixinApi.isVitals(eater) && eater.getConsciousness() !== 'conscious') return 'left';
    if (!this.helping.isThere() || !PerceptionApi.canReach(eater, this.helping.facts.food)) return 'gone';
    return eater.roomFor('solid') < this.helping.facts.litres / this.bites - 1e-9 ? 'full' : null;
  }

  async onComplete(): Promise<void> {
    const how = this.stopped ?? this.whyStop();
    if (how === null) await this.helping.swallow(this.actor, 1 / this.bites, true);
    await this.over(how ?? 'finished');
  }

  onAbort(reason: AbortReason): void {
    // ⚠ The food is its host: it was destroyed, or somebody else had the last.
    this.over(reason === 'host-destroyed' ? 'gone' : 'left').catch(reportBite);
  }

  getHost(): Stuff | null {
    return this.helping.facts.food;
  }

  private async over(how: MealEnd): Promise<void> {
    const eater = this.actor;
    if (eater.isDestroyed()) return;
    const { noun, gone } = this.helping.facts;
    const all = how === 'finished' && this.helping.isCleared();
    const line = all
      ? `You finish the ${noun}.`
      : how === 'full'
        ? "You're full, and leave the rest."
        : how === 'gone'
          ? gone
          : `You leave the rest of the ${noun}.`;
    MessageApi.scene(eater)
      .topic(TOPIC)
      .toSelf(Mml.compose`${line}`)
      .toPeers(all ? Mml.compose`${Mml.actor(eater)} finishes the ${noun}.` : Mml.compose`${Mml.actor(eater)} leaves the rest.`)
      .send();
    await this.onOver(how);
  }
}

/** Where a body is, or `null` for one that is nowhere. */
function placeOf(body: Stuff): Stuff | null {
  return MixinApi.isContainable(body) ? body.getContainer() : null;
}

function reportBite(err: unknown): void {
  console.error('MealEngagement: a bite or its ending failed:', err);
}
