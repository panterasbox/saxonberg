/**
 * `observes` brain — ⭐ **a person keeps a holiday of their people**
 * (culture-language D6): Tolla Ninthall lights a lamp on the back bar on
 * First Cut and reads the count.
 *
 * Candidate. It wants the beat when **today is the holiday** (the culture
 * row's own entry, by path), **its host is on shift**, and **its prop is not
 * standing** on the fixture in the room it stands in. Then it clones the
 * prop onto the fixture — lit, as the row ships it — and runs the steps as
 * lines, in order: a `free` step is a described act, the same to everyone
 * (*reads a count aloud in the hold tongue.* — G6); a `say` step is speech,
 * in the language it names when it names one (`BrainContext.say`'s third
 * argument). When its host's shift ends (`endsShift`, before the roster
 * moves it off) it says `endLine` and takes the prop down — G7's *puts out
 * the lamp and takes it down.*; a beat that finds the prop standing with its
 * host off shift or the day over does the same.
 *
 * ⭐⭐ **The day is kept once.** The host remembers the year it last kept
 * the day (`ctx.state`, the per-host scratch): a lamp a guest walks off with
 * is not set out again, or the back bar would be a lamp faucet. The memory
 * is process memory (P32): a restart on the day re-lights it at most once,
 * and one that finds the lamp standing does nothing.
 *
 * ⭐ **The lamp is hers.** The host remembers the lamp it set out, and
 * takes it down at the shift's end wherever she is — saying the end line
 * only when she stands by it; a lamp no longer on the fixture (a guest took
 * it) is left where it is.
 *
 * ⚠ It reads a culture only by the path its row names — the holiday's own
 * culture, never the host's (the no-degree rule: `lint:no-degree` lists
 * this file as the `observes` reader).
 *
 * The urgency carries no `because`: the framework would say it aloud on the
 * switch, and the observance's own lines are the only ones it has.
 *
 * config: `{ culture: <culture path>, holiday: <its name>, steps: Array<{
 * free: text } | { say: text, language?: <language path> }>, prop: <row
 * path>, on: <fixture row path>, endLine: text }`
 */

import type { EngagementSlot } from '../activity/Engaged';
import type { BrainContext, BrainStatics } from './brain';
import type { Stuff } from '../stuff/Stuff';
import type { Placing } from '../spatial/Placing';
import type { Containable } from '../spatial/Containable';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { ContainmentApi } from '../../api/containment';
import { CultureApi } from '../../api/culture';
import { WorldClockApi } from '../../api/worldclock';
import { DefaultCalendar } from '../time/DefaultCalendar';
import { Quantity } from '../quantity';
import type { TaskKind } from './Urgency';
import { Urgency } from './Urgency';

/** One line of an observance, as its config authors it. */
interface ObservanceStep {
  free?: string;
  say?: string;
  language?: string;
}

/** What the observance should do this beat — keep the day, take it down, or nothing. */
type Observance =
  | { kind: 'keep'; fixture: Stuff & Containable & Placing; year: number }
  | { kind: 'clear'; prop: Stuff & Containable }
  | null;

export const brain = class {
  static label = 'observes';
  static kind: TaskKind = 'social';
  static summary =
    'Keeps a holiday of its people: on the day, on shift, sets out its ' +
    'prop and says the observance; takes the prop down after the shift.';
  static claims: readonly EngagementSlot[] = ['hands'];

  /**
   * ⭐ `critical` while there is an observance to keep: the day comes once a
   * year and its moment is the shift's first beat, so it must beat the
   * day's work — at `wanted` a keeper with a short rail (`restocks`,
   * `pressing` while any par line is short — every fresh world) never kept
   * it (culture-language drive step 12). The brain's own gate (the day, on
   * shift, the prop not standing) makes it fire once. No `because`: the
   * observance's own lines are what the room sees.
   */
  static async urgency(ctx: BrainContext): Promise<Urgency> {
    if (ctx.state.keeping === true) return new Urgency('idle');
    return (await observance(ctx)) ? new Urgency('critical') : new Urgency('idle');
  }

  /**
   * The shift is over: her lamp comes down, wherever she is (the line is
   * said only where she stands by it; otherwise it goes out unseen).
   */
  static endsShift(ctx: BrainContext): void {
    const set = ctx.state[LAMP] as (Stuff & Containable) | undefined;
    delete ctx.state[LAMP];
    if (set && !set.isDestroyed()) {
      const on = set.getPlacement()?.host;
      if (on && on.getTemplatePath() === ctx.config.on) {
        takeDown(ctx, set, MixinApi.isContainable(ctx.host) && sameRoom(ctx.host, on));
      }
      return;
    }
    // A lamp set out before a restart: the one she stands by.
    const standing = setOut(ctx)?.standing;
    if (standing) takeDown(ctx, standing, true);
  }

  static async act(ctx: BrainContext): Promise<void> {
    // ⭐ One observance at a time (culture-language drive step 12): the prop
    // is the memory, but it stands only once the clone has landed, and a
    // second beat — a `critical` rebeat, a staged one — that asks in between
    // finds no lamp and keeps the day again. Claimed before the first await.
    if (ctx.state.keeping === true) return;
    ctx.state.keeping = true;
    try {
      await keep(ctx);
    } finally {
      ctx.state.keeping = false;
    }
  }
} satisfies BrainStatics;

/** One beat's observance: keep the day, or take it down. */
async function keep(ctx: BrainContext): Promise<void> {
  const now = await observance(ctx);
  if (!now) return;
  if (now.kind === 'clear') {
    takeDown(ctx, now.prop, true);
    return;
  }
  const prop = await StuffApi.clone(String(ctx.config.prop));
  if (!MixinApi.isContainable(prop)) {
    throw new Error(`observes: prop '${String(ctx.config.prop)}' is not a thing that can be set down`);
  }
  ContainmentApi.move(prop, now.fixture, 'on');
  ctx.state[KEPT_YEAR] = now.year;
  ctx.state[LAMP] = prop;
  const steps = Array.isArray(ctx.config.steps) ? (ctx.config.steps as ObservanceStep[]) : [];
  for (const step of steps) {
    if (typeof step.free === 'string') {
      ctx.emoteFree(step.free);
    } else if (typeof step.say === 'string') {
      const language = typeof step.language === 'string'
        ? await CultureApi.languages().ensure(step.language)
        : undefined;
      ctx.say(step.say, undefined, language);
    }
  }
}

/**
 * Keep the day (today is the holiday, the host is on shift, the fixture is
 * here and the prop is not on it), take it down (the prop stands and the
 * host is off shift or the day is over), or nothing.
 */
async function observance(ctx: BrainContext): Promise<Observance> {
  const { host, config } = ctx;
  const culturePath = typeof config.culture === 'string' ? config.culture : null;
  const name = typeof config.holiday === 'string' ? config.holiday : null;
  if (!culturePath || !name) return null;
  const here = setOut(ctx);
  if (!here) return null;
  const { fixture, standing } = here;

  // An authored citation: a culture that is not there, or that keeps no such
  // day, is a broken row and throws (P3).
  const culture = await CultureApi.cultures().ensure(culturePath);
  const holiday = culture.holidays().find((h) => h.name === name);
  if (!holiday) throw new Error(`observes: culture '${culturePath}' keeps no holiday '${name}'`);
  const nowS = WorldClockApi.getNow().rawValue();
  const cal = DefaultCalendar.singleton();
  const today = holiday.isOn(nowS, cal);
  const onShift = MixinApi.isEmployed(host) && host.isOnShift();
  const year = cal.decompose(Quantity.of(nowS, 's')).year;

  if (today && onShift && !standing && ctx.state[KEPT_YEAR] !== year) return { kind: 'keep', fixture, year };
  if (standing && (!today || !onShift)) return { kind: 'clear', prop: standing };
  return null;
}

/**
 * The fixture the config names, in the room its host stands in, and the
 * prop standing on it (or null) — or null when the host is not by it.
 */
function setOut(
  ctx: BrainContext,
): { fixture: Stuff & Containable & Placing; standing: (Stuff & Containable) | null } | null {
  const { host, config } = ctx;
  const propPath = typeof config.prop === 'string' ? config.prop : null;
  const onPath = typeof config.on === 'string' ? config.on : null;
  if (!propPath || !onPath || !MixinApi.isContainable(host)) return null;
  const room = host.getContainer();
  if (!room || !MixinApi.isContainer(room)) return null;
  const fixture = room
    .getContents()
    .find((t): t is Stuff & Containable & Placing => t.getTemplatePath() === onPath && MixinApi.isPlacing(t));
  if (!fixture) return null;
  const standing = fixture.getPlaced().find((t) => t.getTemplatePath() === propPath) ?? null;
  return { fixture, standing };
}

/** Take the prop down — saying the end line when its host stands by it. */
function takeDown(ctx: BrainContext, prop: Stuff, seen: boolean): void {
  const endLine = typeof ctx.config.endLine === 'string' ? ctx.config.endLine : '';
  if (endLine && seen) ctx.emoteFree(endLine);
  StuffApi.destruct(prop);
}

/** Does `host` stand in the room `thing` is in? */
function sameRoom(host: Stuff & Containable, thing: Stuff): boolean {
  const here = host.getEnclosingPlace();
  return here !== null && MixinApi.isContainable(thing) && here === thing.getEnclosingPlace();
}

/** `ctx.state` key: the year the day was last kept (process memory, P32). */
const KEPT_YEAR = 'keptYear';
/** `ctx.state` key: the lamp she set out this shift. */
const LAMP = 'lamp';
