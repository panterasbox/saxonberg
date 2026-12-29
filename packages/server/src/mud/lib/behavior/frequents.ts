/**
 * `frequents` brain — a regular: somebody who goes to a place at set hours,
 * takes a seat if there is one, and leaves when the hours are up.
 *
 * ⭐ It is the off-shift half of a working cast (owner, 2026-11-01): the
 * bar has one bartender working and, most evenings, one more of the crew
 * in for a drink — on a stool, not standing around the rail. A rota is
 * just which nights each of them frequents; busy hours are a second
 * window. Nothing here knows it is a bar.
 *
 * Config:
 * - `place` — the templatePath of the place frequented.
 * - `visits` — `{ days, hours }` windows, the roster's own shape and
 *   calendar (weekday 0-based, hours half-open `[start, end)`).
 * - `sit` — optional: a keyword of the seats to take (`stool`). A free one
 *   is picked by occupancy and taken by id, so two regulars never contend
 *   for one word.
 * - `home` — optional: where to go when the visit ends. Absent: back to
 *   wherever it set out from.
 *
 * ⭐ Seated where something is sold, it has ONE round a visit (food-and-drink
 * D60): `Patron.orderRound()` says what, by its own taste and purse, and the next
 * beat has it. Nobody is told why it was that one.
 *
 * ⚠ It never works a shift's hours: an employed host that is on shift is
 * left alone (the roster tick owns where a working hand stands).
 *
 * Moving: it WALKS (`ctx.goTo` — one visible step a beat). A hand who is
 * out of the narrative (off shift at an `offShift: out` house) is not
 * walked in: the roster tick brings them in at the window's opening,
 * through `callsAt` (persistence-model D15) — no route reaches nowhere.
 */

import { MixinApi } from '../../api/mixin';
import { WorldClockApi } from '../../api/worldclock';
import { DefaultCalendar } from '../time/DefaultCalendar';
import { Postures } from '../slot/Postured';
import type { Stuff } from '../stuff/Stuff';
import type { ShiftEntry } from '../employment/Roster';
import { Quantity } from '../quantity';
import { ShiftSchedule } from '../employment/ShiftSchedule';
import type { EngagementSlot } from '../activity/Engaged';
import type { BrainContext, BrainStatics } from './brain';
import { Urgency } from './Urgency';
import type { TaskKind } from './Urgency';
import { NPC } from '../npc/NPC';
import type { Serving } from '../npc/Patron';

/** Game seconds in a day. */
const DAY_S = 86_400;

/** What this beat calls for — read once, by both `urgency` and `act`. */
type Wants = 'go' | 'sit' | 'order' | 'have' | 'leave' | null;

export const brain = class {
  static label = 'frequents';
  static kind: TaskKind = 'social';
  static summary =
    'Goes to a place at set hours as a regular, takes a free seat, has one round of what it likes and can afford, ' +
    'and leaves when the hours are up.';
  static claims: readonly EngagementSlot[] = ['body'];
  /**
   * ⚠ Runs unwatched: a regular sets out from where nobody is looking (a
   * back office, a shed) — gated on an audience, it would only ever leave
   * a room somebody was already watching, i.e. never come in. (A regular
   * out of the narrative is brought in by the roster tick — `callsAt`.)
   * The `eats` / `homes` / `restocks` precedent.
   */
  static presenceGated = false;
  static requiresFree: readonly EngagementSlot[] = ['attention'];

  static urgency(ctx: BrainContext): Urgency {
    switch (brain.wants(ctx)) {
      case 'go':
        return new Urgency('wanted', 'heads out for a drink');
      case 'sit':
        return new Urgency('wanted', 'looks for somewhere to sit');
      case 'order':
      case 'have':
        // Unsaid: the order and the drink are what the room sees.
        return new Urgency('wanted');
      case 'leave':
        return new Urgency('wanted', 'settles up and heads out');
      default:
        return new Urgency('idle');
    }
  }

  /**
   * ⭐ Its place while a visit window is open (persistence-model D15): the
   * roster tick brings a regular in through the place's door on the hour
   * the window opens, by the same entrance a shift uses, and out of the
   * narrative when it closes.
   */
  static callsAt(config: Record<string, unknown>, _nowS: number): string | null {
    const place = typeof config.place === 'string' ? config.place : '';
    return place && brain.inVisit(config.visits) ? place : null;
  }

  static async act(ctx: BrainContext): Promise<void> {
    const host = ctx.host;
    if (!MixinApi.isCommandGiver(host) || !MixinApi.isContainable(host)) return;
    const place = String(ctx.config.place ?? '');
    switch (brain.wants(ctx)) {
      case 'go': {
        const from = host.getContainer()?.getTemplatePath();
        if (from && ctx.state.from === undefined) ctx.state.from = from;
        ctx.state.visiting = true;
        await ctx.goTo(place);
        return;
      }
      case 'sit': {
        const seat = brain.freeSeat(host, String(ctx.config.sit));
        if (seat) await host.forceCommand(`sit #${seat.stuffId}`);
        return;
      }
      case 'order': {
        if (!(host instanceof NPC)) return;
        // Asked, whatever comes of it: one round a visit.
        ctx.state.orderedAt = WorldClockApi.getNow().rawValue();
        const served = await host.orderRound();
        if (served) ctx.state.served = served;
        return;
      }
      case 'have': {
        const served = ctx.state.served as Serving;
        delete ctx.state.served;
        if (host instanceof NPC) await host.haveServing(served);
        return;
      }
      case 'leave': {
        if (MixinApi.isPosed(host) && host.currentRest()) await host.forceCommand('stand');
        const home = String(ctx.config.home ?? ctx.state.from ?? '');
        ctx.state.visiting = false;
        delete ctx.state.from;
        if (home) await ctx.goTo(home);
        return;
      }
      default:
        return;
    }
  }

  /** What the host wants this beat, if anything. */
  static wants(ctx: BrainContext): Wants {
    const host = ctx.host;
    const place = typeof ctx.config.place === 'string' ? ctx.config.place : '';
    if (!place || !MixinApi.isContainable(host)) return null;
    if (MixinApi.isEmployed(host) && host.shiftState() === 'on-shift') return null;
    const here = host.getContainer()?.getTemplatePath() === place;
    if (brain.inVisit(ctx.config.visits)) {
      if (!here) return 'go';
      const sit = ctx.config.sit;
      const seated = MixinApi.isPosed(host) && host.currentRest() !== null;
      if (typeof sit === 'string' && !seated && brain.freeSeat(host, sit)) return 'sit';
      if (ctx.state.served) return 'have';
      if (seated && host instanceof NPC && brain.sellsHere(host) && !brain.hasOrdered(ctx)) return 'order';
      return null;
    }
    // Only a visit it MADE ends here — a regular who happens to be in the
    // place for another reason is not sent home by this brain.
    return here && ctx.state.visiting === true ? 'leave' : null;
  }

  /** Is the clock inside one of the visit windows (the roster's calendar)? */
  static inVisit(raw: unknown): boolean {
    return brain.inVisitAt(raw, WorldClockApi.getNow().rawValue());
  }

  /** …or was it, at `nowS`? */
  static inVisitAt(raw: unknown, nowS: number): boolean {
    if (!Array.isArray(raw)) return false;
    const date = DefaultCalendar.singleton().decompose(Quantity.of(nowS, 's'));
    // The roster's one reading of a window (organism-sleep D17): a night
    // window `[22, 6)` runs on into the small hours, as a shift's does.
    return new ShiftSchedule(raw as ShiftEntry[]).covers({ weekday: date.weekday, hour: date.hour });
  }

  /** Is anything sold where the host sits? */
  static sellsHere(host: Stuff): boolean {
    const room = MixinApi.isContainable(host) ? host.getContainer() : null;
    return room !== null && MixinApi.isContainer(room) && room.getContents().some((x) => MixinApi.isPricedOffer(x));
  }

  /** Has it had its round THIS visit: asked since, with the window open every hour between? */
  static hasOrdered(ctx: BrainContext): boolean {
    const then = ctx.state.orderedAt;
    if (typeof then !== 'number') return false;
    const now = WorldClockApi.getNow().rawValue();
    if (now - then >= DAY_S) return false;
    for (let t = then; t < now; t += 3600) if (!brain.inVisitAt(ctx.config.visits, t)) return false;
    return true;
  }

  /** A seat in the host's room answering to `keyword` with a free posture slot. */
  static freeSeat(host: Stuff, keyword: string): Stuff | null {
    if (!MixinApi.isContainable(host) || !MixinApi.isSlottable(host)) return null;
    const room = host.getContainer();
    if (!room || !MixinApi.isContainer(room)) return null;
    for (const x of room.getContents()) {
      if (!MixinApi.isPostured(x) || !MixinApi.isPerceptible(x)) continue;
      if (!x.getKeywords().includes(keyword)) continue;
      // ⚠ A SEATING slot that is free — not just any open slot: a stool
      // has others, and "any open slot" sent a regular to sit on an
      // occupied stool ("a bar stool is occupied").
      if (x.getSlotsAcceptingPosture(Postures.Sit).some((slot) => !x.isSlotFull(slot))) return x;
    }
    return null;
  }
} satisfies BrainStatics;
