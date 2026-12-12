/**
 * Line — ⭐⭐ **a length with two ends** (cordage D1; the diving build's
 * `Lifeline` until cordage moved it here). The FIXED end is whoever holds
 * the line — the tender on the quay, the line in their hands; the FREE end
 * is the person or the load on it. Everything anybody does with a line is
 * one of three acts on this object, whatever the line is made of:
 *
 *  - **`throw <line> to <person>`** — the holder throws the free
 *    end to somebody here or in the water beside here. A body in the water
 *    that has the line is held up by it while it is held (*reach, throw,
 *    don't go*).
 *  - **`tug <end>`** — the person on the free end signals up it; the
 *    holder feels it. One tug, all is well; two, haul me up; three, give
 *    me more line.
 *  - **`pull line`** — the holder brings whoever is on the end up one band
 *    of the water, then up the quay steps, conscious or not — hand over
 *    hand, so the meters take time. Weight is what a pull pays, never a
 *    skill check.
 *
 * ⭐ Substrate, never instanced: a ROPE (`platform/thing/Rope`) is one
 * line, a diving pack's air HOSE another — the owner's rule, *a rope and a
 * hose are different things; if they share a superclass that's fine*. The
 * free end each mints is its own row (`static END_ROW`): a rope's end can be
 * climbed, a hose's cannot.
 *
 * ⚠ Who is on the line is RUNTIME — a live ref, dropped on a restart. A
 * line is made fast for a dive; it does not outlive the dive.
 */

import GoodBase from '../stuff/Good';
import { TossableMixin, type TossOutcome } from './Tossable';
import { PullableMixin, type PullOutcome, type PullSense } from './Pullable';
import type { Stuff } from '../stuff/Stuff';
import type { Container } from './Container';
import type { Containable } from './Containable';
import type { CommandContributions } from '../../api/command';
import type { FieldMeta } from '../mixin';
import type { Buoy } from '../place/Buoy';
import { MixinApi } from '../../api/mixin';
import { GrammarApi } from '../../api/grammar';
import { ContainmentApi } from '../../api/containment';
import { MessageApi } from '../../api/message';
import { Mml } from '../../api/mml';
import { WorldClockApi } from '../../api/worldclock';
import { StuffApi } from '../../api/stuff';
import { BiomeApi } from '../../api/biome';
import type LineEnd from '../../platform/thing/LineEnd';

/**
 * ⭐ What a line will bring up off the bottom, kg as it weighs in the
 * water — a hand-over-hand haul. Heavier needs air under it (a `Buoy` lashed to it);
 * a person on the end is always hauled (their own body all but floats).
 */
const HAUL_LIMIT_KG = 80;

/** A haul's effort per kg brought up one place, W over a short pull. */
const HAUL_W_PER_KG = 4;

/** How fast a line comes in hand over hand with nothing heavy on it, m per real second. */
const PULL_MPS = 0.6;

/** The quay steps at the top: getting a body up them and out, real seconds. */
const STEPS_S = 5;

/**
 * Tugs this close together are one signal, REAL seconds — the line is a
 * player at a keyboard, like the breath (finalize sweep: at 20 game-seconds
 * two tugs had to land within 1.7 real seconds to read as "haul me up").
 */
const SIGNAL_WINDOW_S = 20;

/** What a line signal means, by its count of tugs. */
const SIGNALS: Readonly<Record<number, string>> = {
  1: 'one tug — all is well',
  2: 'two tugs — haul me up',
  3: 'three tugs — give me more line',
};

/** A line signal as the holder reads it. */
export interface LineSignal {
  tugs: number;
  atS: number;
}

/** What a line act did — the line's own words, or why not. */
export type LineOutcome = { ok: true; line: string } | { ok: false; reason: string; line: string };

export default class Line extends PullableMixin(TossableMixin(GoodBase)) {
  /** ⭐ A line gives and coils (size and carrying D1). */
  static defaultShape = 'flexible';

  static commandContributions: CommandContributions = {
    self: [],
    // Whoever holds it (`environment` — item → holder) throws and pulls
    // (`throw` is everyone's verb; the line answers it as `Tossable`);
    // the person on the free end tugs on the END they hold (`LineEnd`). A
    // line lying on the quay is `peers` to whoever stands there.
    environment: ['platform/cmd/inventory/cordage/pull.yaml'],
    peers: ['platform/cmd/inventory/cordage/pull.yaml'],
  };

  static fieldMeta: FieldMeta = {
    lengthM: { persistent: true, authorable: true },
  };

  /** ⭐ The free end's row — minted when the line is made fast. A rope's
   *  end is its own (it can be climbed); a plain line's is this one. */
  static END_ROW = '/platform/thing/line-end';

  /** How much line there is, m — how deep it reaches. */
  public lengthM = 20;

  /** The free end, in somebody's hands (runtime; minted when made fast). */
  private _end: LineEnd | null = null;

  /** The tugs the holder has felt, newest last (runtime). */
  private _tugs: number[] = [];

  /**
   * @hook What the free end is called, when it is not the row's own words
   * — the end of a hose is a hose's end (the underwater browser walk: a
   * suited diver typed `tug hose` and was told they had no line). Default:
   * the row's.
   */
  public endWords(): { short: string; keywords: string[] } | null {
    return null;
  }

  /** The free end, while somebody is on it (or it is fast to a load). */
  public getEnd(): LineEnd | null {
    const end = this._end;
    if (end === null || end.isDestroyed()) {
      this._end = null;
      return null;
    }
    return end;
  }

  public getLengthM(): number {
    return this.lengthM;
  }

  /** The person on the free end — whoever holds it — or null. */
  public getOnEnd(): Stuff | null {
    const end = this._end;
    if (end === null || end.isDestroyed()) {
      this._end = null;
      return null;
    }
    return end.getHolder();
  }

  /** Whoever holds the fixed end — a person carrying the line — or null. */
  public getHolder(): Stuff | null {
    const at = this.getContainer() as Stuff | null;
    return at !== null && at.isAgent?.() ? at : null;
  }

  /** Make a person fast to the free end: its end goes into their hands. */
  public async makeFast(who: Stuff): Promise<void> {
    await this.castOff();
    if (!MixinApi.isContainer(who)) return;
    await this.mintEnd(who);
  }

  /**
   * Mint the free end into `into` — somebody's hands, or the bottom of a
   * drop the line hangs down (cordage D11) — tied to `tiedTo` there when
   * the line was made fast round something across (a ship's rope round a
   * bollard ashore).
   */
  protected async mintEnd(into: Stuff & Container, tiedTo: Stuff | null = null): Promise<LineEnd> {
    const end = await StuffApi.clone<LineEnd>((this.constructor as typeof Line).END_ROW);
    end.attachTo(this, tiedTo);
    // Into a person's hands (the flip, W7): received, else at their feet.
    ContainmentApi.move(end, into);
    this._end = end;
    this._tugs = [];
    return end;
  }

  /**
   * The free end was untied from `load` (a fixture, a thing on the bed)
   * and is in `by`'s hands now — cordage's `untie end`.
   *
   * @hook Default: nothing. A rope a structure made fast across tells it
   *   (a ship's line cast off a bollard).
   */
  public async endUntied(by: Stuff, load: Stuff): Promise<void> {
    void by;
    void load;
  }

  /** Let go of the free end: whoever had it is off the line. */
  public async castOff(): Promise<void> {
    const who = this.getOnEnd();
    if (who !== null && MixinApi.isRespiration(who)) who.releaseHold();
    const end = this._end;
    this._end = null;
    this._tugs = [];
    if (end !== null && !end.isDestroyed()) StuffApi.destruct(end);
  }

  /**
   * ⭐ `throw <line> to <person>`: the free end, to somebody
   * here or in the water one way from here — a thrown line crosses that
   * gap where a hand cannot.
   */
  public override async tossTo(thrower: Stuff, who: string): Promise<TossOutcome> {
    const target = this.personWithinReach(thrower, who.trim().toLowerCase());
    if (target === null) {
      return { ok: false, reason: 'no-such-person', line: `You see no ${who} to throw it to.` };
    }
    const out = await this.heaveTo(thrower, target);
    if (!out.ok) return { ok: false, reason: out.reason, line: out.line };
    return {
      ok: true,
      self: Mml.compose`${out.line}`,
      peers: Mml.compose`${Mml.actor(thrower)} throws the end of a line to ${Mml.actor(target)}.`,
    };
  }

  /* ─────────────────────────── heave ─────────────────────────── */

  /**
   * ⭐ Throw the free end to `target` — here, or in the water beside here
   * (the basin below the quay). A body in the water that has the line is
   * held up by it while somebody holds the other end.
   */
  public async heaveTo(by: Stuff, target: Stuff): Promise<LineOutcome> {
    if (this.getHolder() !== by) {
      return { ok: false, reason: 'not-holding', line: `You are not holding ${this.getPresentation()}.` };
    }
    if (target === by) return { ok: false, reason: 'self', line: 'You keep hold of your own end.' };
    if (!this.withinReach(by, target)) {
      return { ok: false, reason: 'out-of-reach', line: `You cannot reach ${target.describeFor(by)} with it from here.` };
    }
    await this.makeFast(target);
    const medium = MixinApi.isRespiration(target) ? target : null;
    if (medium !== null && MixinApi.isContainable(target)) {
      const place = target.getContainer();
      if (place !== null && MixinApi.isWaterPlace(place) && place.depthNow() > 0) medium.holdUp();
    }
    try {
      MessageApi.scene(target)
        .topic('act.deed')
        .toSelf(Mml.compose`A line comes snaking out to you from ${Mml.actor(by)}, and you have hold of it.`)
        .send();
    } catch {
      // decoration
    }
    return { ok: true, line: `You heave the end of ${this.getPresentation()} to ${target.describeFor(by)}.` };
  }

  /**
   * ⭐ The person a holder means by `word`, within a throw of them: here,
   * or one obvious way from here (the water below the quay). The LINE
   * answers how far it reaches.
   */
  public personWithinReach(holder: Stuff, word: string): Stuff | null {
    if (word === '') return null;
    const here = MixinApi.isContainable(holder) ? holder.getContainer() : null;
    if (here === null) return null;
    const places: Stuff[] = [here];
    if (MixinApi.isExitable(here)) {
      for (const { dest } of here.getObviousNeighbours()) places.push(dest);
    }
    // ⭐ By what the HOLDER knows them as (found by the underwater browser
    // walk): a stranger is "a human", and the line went only to a real name
    // nobody had been told — then said it back. Named by the one rule
    // (naming overhaul D-C4); nearer places first.
    const people: Stuff[] = [];
    for (const place of places) {
      if (!MixinApi.isContainer(place)) continue;
      for (const who of place.getContents()) if (who !== holder && who.isAgent?.()) people.push(who);
    }
    const answer = GrammarApi.nameAmong(
      word,
      people.map((who) => ({
        value: who,
        keywords: [...who.perceivedKeywordsFor(holder), who.describeFor(holder)].map((k) => k.toLowerCase()),
        title: who.describeFor(holder),
      })),
    );
    return answer.kind === 'one' ? answer.one : answer.kind === 'tie' ? answer.tie[0]! : null;
  }

  /** Here, or one obvious way from here (the water below the quay). */
  private withinReach(by: Stuff, target: Stuff): boolean {
    const here = MixinApi.isContainable(by) ? by.getContainer() : null;
    const there = MixinApi.isContainable(target) ? target.getContainer() : null;
    if (here === null || there === null) return false;
    if (here === there) return true;
    if (!MixinApi.isExitable(here)) return false;
    return here.getObviousNeighbours().some(({ dest }) => dest === there);
  }

  /* ─────────────────────────── tug ─────────────────────────── */

  /**
   * ⭐ A signal up the line, felt by whoever holds the other end. Tugs a
   * few seconds apart are one signal; the holder is told the count.
   */
  public tugBy(by: Stuff): LineOutcome {
    if (this.getOnEnd() !== by) {
      return { ok: false, reason: 'not-on-line', line: 'You are not on the end of that line.' };
    }
    const nowS = this.nowS();
    this._tugs = this._tugs.filter((t) => nowS - t <= SIGNAL_WINDOW_S);
    this._tugs.push(nowS);
    const count = Math.min(3, this._tugs.length);
    const holder = this.getHolder();
    if (holder !== null) {
      try {
        MessageApi.scene(holder)
          .topic('act.deed')
          .toSelf(Mml.compose`The line in your hands jerks: ${SIGNALS[count] ?? `${count} tugs`}.`)
          .send();
      } catch {
        // decoration
      }
    }
    return { ok: true, line: count === 1 ? 'You tug the line once.' : `You tug the line again — ${count} in a row.` };
  }

  /** The signal the holder last felt, if one is still fresh. */
  public lastSignal(): LineSignal | null {
    const nowS = this.nowS();
    const fresh = this._tugs.filter((t) => nowS - t <= SIGNAL_WINDOW_S);
    if (fresh.length === 0) return null;
    return { tugs: Math.min(3, fresh.length), atS: fresh[fresh.length - 1]! };
  }

  /* ─────────────────────────── haul (Pullable) ─────────────────────────── */

  /**
   * ⭐ Bring whoever is on the end up one band of the water — then out up
   * the steps, conscious or not. The way up is the water's own: the
   * band's `up`, the basin's way up to the quay.
   */
  public override async pullBy(puller: Stuff, sense: PullSense | null): Promise<PullOutcome> {
    if (sense === 'down') {
      return { ok: false, reason: 'pay-out', line: 'You pay out line; the weight on the end takes it down.' };
    }
    if (this.getHolder() !== puller) {
      return { ok: false, reason: 'not-holding', line: `You are not holding ${this.getPresentation()}.` };
    }
    const diver = this.getOnEnd();
    if (diver === null || !MixinApi.isContainable(diver)) {
      return { ok: false, reason: 'nobody-on-line', line: 'There is nobody on the end of the line.' };
    }
    const where = diver.getContainer();
    const here = MixinApi.isContainable(puller) ? puller.getContainer() : null;
    if (where === null || here === null) {
      return { ok: false, reason: 'nobody-on-line', line: 'The line goes nowhere.' };
    }
    if (where === here) {
      return { ok: false, reason: 'already-up', line: `${GrammarApi.cap(diver.describeFor(puller))} is already up beside you.` };
    }
    let next: (Stuff & Container) | null = null;
    // The water's own way up, from wherever they are…
    if (MixinApi.isExitable(where)) {
      const up = where.getExit('up');
      if (up) {
        try {
          next = await up.resolveDestination();
        } catch {
          next = null;
        }
      }
    }
    // …or straight to the puller, when they are one way away.
    if (next === null && MixinApi.isExitable(here) &&
        here.getObviousNeighbours().some(({ dest }) => dest === where)) {
      next = here as Stuff & Container;
    }
    if (next === null) {
      return { ok: false, reason: 'no-way-up', line: 'The line is fast on something; it will not come.' };
    }
    // ⭐ A load (not a person) pays its weight in the water, less what air lifts it.
    const isLoad = !diver.isAgent?.();
    let loadKg = 0;
    if (isLoad) {
      const inWater = MixinApi.isWaterPlace(where) && where.depthNow() > 0;
      const depthM = inWater ? Math.max(0, BiomeApi.mediumFor(diver).depthM) : 0;
      const lashed = inWater ? this.buoysOf(diver, where) : [];
      const kg = MixinApi.isTangible(diver) ? diver.getMass().rawValue() : 0;
      const netKg = Math.max(0, kg - lashed.reduce((sum, bag) => sum + bag.liftKg(depthM), 0));
      loadKg = netKg;
      if (inWater && netKg > HAUL_LIMIT_KG) {
        return {
          ok: false,
          reason: 'too-heavy',
          line: `You pull until your arms crack; ${diver.describeFor(puller)} will not come up off the bottom. It wants air under it.`,
        };
      }
      if (MixinApi.isExerting(puller)) puller.exert({ durationS: 30, powerW: Math.min(600, 80 + netKg * HAUL_W_PER_KG) });
    }
    // ⭐ The meters cost time (underwater review): hand over hand, slower
    // the more the load weighs in the water, and the steps at the top.
    const fromM = MixinApi.isWaterPlace(where) ? Math.max(0, BiomeApi.mediumFor(diver).depthM) : 0;
    const toM = next !== here && MixinApi.isWaterPlace(next) ? Math.max(0, next.mediumFor(diver).depthM) : 0;
    const speed = PULL_MPS * Math.max(0.3, 1 - loadKg / (2 * HAUL_LIMIT_KG));
    const realS = Math.max(0, fromM - toM) / speed + (next === here ? STEPS_S : 0);
    const to = next;
    return {
      ok: true,
      self: Mml.compose`You take the strain on ${Mml.thing(this as unknown as Stuff)} and pull, hand over hand.`,
      peers: Mml.compose`${Mml.actor(puller)} pulls on a line, hand over hand.`,
      takes: { realS, finish: () => this.landPull(puller, diver, where, to) },
    };
  }

  /**
   * The pull lands: whoever is on the end comes up into `next` — if the
   * line is still in the puller's hands and they are still where the pull
   * began. Anything else and the pull came to nothing.
   */
  private async landPull(
    puller: Stuff,
    diver: Stuff & Containable,
    where: Stuff & Container,
    next: Stuff & Container,
  ): Promise<PullOutcome> {
    if (this.getHolder() !== puller || this.getOnEnd() !== diver || diver.getContainer() !== where) {
      return { ok: false, reason: 'line-slipped', line: 'The line goes slack in your hands; whatever was on it is not where it was.' };
    }
    const here = MixinApi.isContainable(puller) ? puller.getContainer() : null;
    const isLoad = !diver.isAgent?.();
    if (MixinApi.isRespiration(diver)) diver.releaseHold();
    const bags = isLoad ? this.buoysOf(diver, where) : [];
    const out = next === here;
    // ⭐ Out of the water, the water gives them up (river D22, review): its
    // hold on them — a strainer, a jammed foot — lets go, as it does for a
    // hand. A line and a hand land the same way.
    if (out && MixinApi.isHaulOut(where)) where.deliverOut(diver, next);
    else ContainmentApi.move(diver, next);
    for (const bag of bags) ContainmentApi.move(bag as never, next);
    this._end?.followLoad();
    if (MixinApi.isRespiration(diver) && !out && MixinApi.isWaterPlace(next) && next.depthNow() > 0 &&
        next.surfacePlace() === (next as unknown as Stuff)) {
      diver.holdUp();
    }
    if (!isLoad) {
      try {
        MessageApi.scene(diver)
          .topic('act.deed')
          .toSelf(out
            ? Mml.compose`The line drags you up the steps and out of the water.`
            : Mml.compose`The line pulls you upward through the water.`)
          .send();
      } catch {
        // decoration
      }
      // The pull is the line's to say; where it left them is the look's.
      if (MixinApi.isMobile(diver)) await diver.autoLookOnArrival();
    }
    if (out) await this.castOff();
    return {
      ok: true,
      self: out
        ? Mml.compose`You pull ${Mml.actor(diver)} up the steps and out of the water.`
        : Mml.compose`The weight on the end of ${Mml.thing(this as unknown as Stuff)} comes up a length — there is more line still in the water.`,
      peers: Mml.compose`${Mml.actor(puller)} brings a line in.`,
    };
  }

  /**
   * ⭐ What holds the load up beside it (cordage D20): an air bag lashed to
   * an anchor, asked through the kernel's `Buoy` protocol so a line need
   * not know the pack that makes the bag.
   */
  private buoysOf(load: Stuff, where: Stuff): (Stuff & Buoy)[] {
    if (!MixinApi.isContainer(where)) return [];
    const out: (Stuff & Buoy)[] = [];
    for (const c of where.getContents()) if (MixinApi.isBuoy(c) && c.buoys(load)) out.push(c);
    return out;
  }

  /** Real seconds now — game time over the world's rate (as the breath reads). */
  private nowS(): number {
    try {
      const scale = WorldClockApi.getScale();
      return WorldClockApi.getNow().rawValue() / (Number.isFinite(scale) && scale > 0 ? scale : 1);
    } catch {
      return 0;
    }
  }
}
