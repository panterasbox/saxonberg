/**
 * `hauls` brain (`/trade/haulage/behavior/hauls`) — ⭐⭐ **the reserve
 * supply of the realm's first labor market.**
 *
 * Each beat the carter reads the boards, and for every posted haul that
 * **nobody has taken inside its window** he does the work himself:
 * walks to the origin, picks up the crate, journeys to the destination,
 * puts it down, and turns the gig in.
 *
 * Three things that buys at once, and the third is the one that matters:
 *
 *  1. the economy stays **DAU-independent** — the standing commitment
 *     holds, because the NPC always covers;
 *  2. every NPC-performed haul is **visibly a job a player could have
 *     taken and didn't** — the labor market is legible even when nobody
 *     is in it;
 *  3. ⭐⭐ **the NPC is the reserve supply, so it SETS THE WAGE.** A
 *     player cannot charge more than the carter costs and need not
 *     accept less. The reservation wage, doing real work.
 *
 * ## ⚠ It does not CLAIM
 *
 * Gigs are posted `--bounty`: no claim step, escrow held from post,
 * anyone may turn it in. So the carter never takes a gig off the board
 * — he simply does one nobody else did, and turns it in. That dodges
 * contract.md's deferred *"NPC claiming brains"* seam entirely, and it
 * is why **a player who does it first is paid and the carter finds
 * nothing** (AC15e): the gig is settled and gone by the time he looks.
 *
 * ## ⚠ The window is the CARTER's patience, not the posting's lifetime
 *
 * Postings are minted with no expiry. If the posting lapsed instead, the
 * escrow would revert and the venue would go unstocked — the exact
 * regression D11 forbids. So the gig stays open forever and the carter
 * waits `haulage.gigWindowGameHours` before covering it. **The venue is
 * stocked either way** (AC15f), and the window is what makes the job
 * visible to a player first.
 *
 * ## ⭐ It moves on the SAME `Journey` a player drives
 *
 * There is no second implementation (AC14). The carter plans a route on
 * a lane and runs a `Journey`, exactly as `journey to <place>` does —
 * so a background haul passes through every room on the way, and a busy
 * road is visibly busy whether or not anybody is playing.
 *
 * ⚠ Every act is a literal verb through `forceCommand`, so the carter is
 * subject to the rules a person is: a blocked road stops him, a rig he
 * cannot handle refuses him, and a gig he cannot reach he does not do.
 * It inherits `consigns`' guards line for line — bounded loops, never a
 * bare `get <keyword>`, and home is re-taken in `finally`.
 *
 * config: `{ boards: string[], lane?: string, batch?: number, gates?:
 * Gate[] }` — the boards it watches (template paths), the lane it
 * travels (default `city`), how many gigs it will cover per beat
 * (default 1, because a haul is a long act and a carter who did four at
 * once would be teleporting in all but name), and the TPA legs it may
 * ride where no road reaches.
 *
 * ## ⭐ The gate leg (eternal-city D15)
 *
 * `journey` plans over ground and the TPA is not a lane (a derived TPA
 * lane is logistics-slate's, and retires this config). So where the road
 * ends, the carter rides like a player: a `gates:` entry `{ from, to, at,
 * enter?, stop }` says that from somewhere under the extent `from`, to
 * somewhere under `to`, he journeys to `at` (the place the console
 * stands in), `go <enter>` when it stands in a booth, `tpa register`
 * (so the way back is on his pass), `wallet use house`, `teleport
 * <stop>`, `go out` when he lands inside a vessel, and journeys on. Every
 * step a typed verb; the TPA pack is never imported.
 *
 * ## ⭐ A supply order is bought to its measure, and put where it was asked
 *
 * A venue's order names a CATEGORY and a quantity (*supply 6 litres of
 * gin*), and its destination is a fixture (the receiving bench), not a
 * place. So he buys units of whatever on the counter answers the
 * condition until he holds the measure (or can hold no more), journeys to
 * the fixture's ROOM, and puts each one on (or in) it.
 */

import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { AppApi } from '@saxonberg/server/mud/api/app';
import { ContractApi } from '@saxonberg/server/mud/api/contract';
import { Condition } from '@saxonberg/server/mud/lib/employment/Condition';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { AppSettingKeys } from '@saxonberg/server/mud/lib/config/AppSettings';
import type { CommandGiver } from '@saxonberg/server/mud/lib/command/CommandGiver';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Mobile } from '@saxonberg/server/mud/lib/spatial/Mobile';
import type { Containable } from '@saxonberg/server/mud/lib/spatial/Containable';
import type { Container } from '@saxonberg/server/mud/lib/spatial/Container';
import type { ContractRecord } from '@saxonberg/server/mud/lib/employment/ContractRecord';
import { Urgency } from '@saxonberg/server/mud/lib/behavior/Urgency';
import type { TaskKind } from '@saxonberg/server/mud/lib/behavior/Urgency';
import type { EngagementSlot } from '@saxonberg/server/mud/lib/activity/Engaged';
import type {
  BrainContext,
  BrainStatics,
} from '@saxonberg/server/mud/lib/behavior/brain';
import { CommandLineApi } from '@saxonberg/server/mud/api/command-line';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import type { ConditionData } from '@saxonberg/server/mud/lib/employment/Condition';
/*
 * ⭐⭐ **The pack→pack import of `LaneCatalogue` is GONE**, and that is
 * the routing build's quietest win. This brain used to reach across
 * into the transport pack to run a route search it then discarded; it
 * issues the verb and lets the verb plan, so a haulage brain no longer
 * knows that lanes exist at all. `trade-haulage` now depends on
 * transport for nothing but the vehicle rows its gigs name, which is
 * content.
 */

/** Game hours a posted haul waits for a player before the carter covers it. */
const DEFAULT_WINDOW_GAME_HOURS = 6;
/** ⚠ One. A haul is a long act; a carter doing four a beat is teleporting. */
const DEFAULT_BATCH = 1;
const ONE_GAME_HOUR_S = 3_600;
/** ⚠ A bound on one gig's purchases — a bad measure must never buy a counter out. */
const MAX_UNITS = 24;

/** One TPA leg the carter may ride (see the module doc). */
interface Gate {
  from: string;
  to: string;
  at: string;
  enter: string;
  stop: string;
}

type Carter = Stuff & Mobile & Containable & Container & CommandGiver;

/** The brain's own walk (`ctx.goTo`): to a place on foot; true once there. */
type OnFoot = (place: string) => Promise<boolean>;

/** The transport pack's vehicle marker — what affords `journey`. */
const VEHICULAR_MIXIN = 'VehicularMixin';

export const brain = class {
  static label = 'hauls';
  static kind: TaskKind = 'work';
  static summary =
    'Reads the boards and performs any posted haul nobody took inside its window — the reserve supply of the labor market.';
  static discipline = 'teamstering';
  static consumes: readonly string[] = ['freight'];
  static claims: readonly EngagementSlot[] = ['hands', 'body'];
  static urgency(): Urgency {
    return new Urgency('wanted', 'reads the board and shoulders the next load');
  }
  static presenceGated = false;
  // A functional poller (it moves freight), not ambient chatter —
  // exempt from the global ambient-cadence dial.
  static ambient = false;

  static async act(ctx: BrainContext): Promise<void> {
    const host = ctx.host;
    if (
      !MixinApi.isMobile(host) ||
      !MixinApi.isContainer(host) ||
      !MixinApi.isCommandGiver(host)
    ) {
      return;
    }
    const carter = host as Carter;
    const boards = stringList(ctx.config.boards);
    if (boards.length === 0) return;
    const gates = gateList(ctx.config.gates);

    const nowS = WorldClockApi.getNow().rawValue();
    const windowS = windowGameHours() * ONE_GAME_HOUR_S;
    const batch = positiveInt(ctx.config.batch, DEFAULT_BATCH);

    // Everything posted, oldest first — the longest-waiting job is the
    // one a carter goes to, and it is also the one a player has had the
    // most chance to take.
    const waiting: ContractRecord[] = [];
    for (const board of boards) {
      for (const gig of await ContractApi.openGigsOn(board)) {
        // ⚠ Untaken AND past its window. A gig somebody is holding is
        // theirs; a gig posted a moment ago is a player's chance.
        if (gig.claimant !== '') continue;
        if (nowS - gig.postedAt < windowS) continue;
        if (gig.origin === '') continue;
        waiting.push(gig);
      }
    }
    if (waiting.length === 0) return;
    waiting.sort((a, b) => a.postedAt - b.postedAt);

    const home = carter.getContainer();
    for (const gig of waiting.slice(0, batch)) {
      // ⭐ `lane` is an OPTIONAL restriction the author may declare,
      // not a default. It used to fall back to `'city'`, which made
      // every carter in the realm a city carter whatever road it was
      // standing on; absent, the vehicle's mode decides the ways.
      await cover(carter, gig, String(ctx.config.lane ?? ''), gates, ctx.goTo);
    }
    // Back to the yard. In a `finally`-shaped position for the same
    // reason `consigns` re-takes home: a beat that died mid-route must
    // not strand the carter at somebody else's counter.
    if (home && MixinApi.isContainer(home) && carter.getContainer() !== home) {
      // ⚠ No lane named: the home leg used to hard-code `'city'`,
      // which was only ever right because every carter happened to
      // live on it. The vehicle's mode decides the ways now.
      await travel(carter, home.getTemplatePath() ?? '', '', gates, ctx.goTo);
    }
  }
} satisfies BrainStatics;

/** Do one gig: fetch, carry, put down, turn in. */
async function cover(
  carter: Carter,
  gig: ContractRecord,
  lane: string,
  gates: readonly Gate[],
  walk: OnFoot,
): Promise<void> {
  const destination = gig.clause?.condition.destinationPath ?? '';
  if (destination === '') return;
  // ⭐ An order lands on a FIXTURE (the receiving bench): the carter
  // journeys to the room it stands in and puts the goods on it.
  const target = destinationOf(destination);
  if (!target) return;

  // 1 · To the origin.
  if (!(await travel(carter, gig.origin, lane, gates, walk))) return;

  // 2 · Pick the consignment up. ⚠⚠ `get 1 <kw>`, never a bare
  // `get <kw>`: `get` binds GREEDILY, and a floor holding many crates
  // would otherwise put every one of them in the carter's arms — the
  // batch cap above would then bound nothing at all. The `consigns`
  // brain learned this the expensive way (a profile put 54% of the
  // process in the resulting inventory walk).
  let load: (Stuff & Containable)[] = [];
  const crate = crateFor(carter, gig);

  // ⭐⭐ **A SUPPLY order is bought, not collected.** The two legs of
  // this economy are genuinely different acts:
  //
  //   - a PRODUCER's crate is already made and already the house's, so
  //     the carriage is pure carriage — no capital, the labor market's
  //     first rung;
  //   - a VENUE's order names goods standing on somebody's counter, and
  //     whoever fetches them **buys them and is reimbursed by the
  //     reward**. That is what a supply run actually is, it keeps the
  //     supplier paid and the consignors' resale intact, and it makes
  //     a real second rung with working capital.
  //
  // ⚠ The keeper could not do this herself: `buy` happens at a counter
  // and she no longer travels. So it is the hauler's, exactly as it
  // would be for a player taking the same job.
  if (crate) {
    const kw = keywordOf(crate);
    if (!kw) return;
    if (crate.getContainer() !== (carter as unknown as Stuff)) {
      await carter.forceCommand(`get 1 ${CommandLineApi.word(kw)}`);
      if (crate.getContainer() !== (carter as unknown as Stuff)) return;
    }
    load = [crate];
  } else {
    load = await buyAtOrigin(carter, gig);
    if (load.length === 0) return;
  }

  // 3 · Carry it. The same `Journey` a player drives — no second
  // movement implementation anywhere (AC14/AC5).
  if (!(await travel(carter, target.room, lane, gates, walk))) return;

  // 4 · Put it down where it was wanted, and turn the gig in. The
  // completion pays the escrow to the carter's employer and announces
  // the issuer's `onContractSettled`, which files the bill of lading — so the
  // brain's carriage is on the paper exactly like a counter tender's.
  for (const item of load) {
    if (item.getContainer() !== (carter as unknown as Stuff)) continue;
    const kw = keywordOf(item);
    if (!kw) continue;
    await carter.forceCommand(
      target.onto
        ? `put ${CommandLineApi.word(kw)} ${target.onto}`
        : `drop ${CommandLineApi.word(kw)}`,
    );
  }
  // ⭐ By its paper's path (paths D11) — the number is its board's, and the
  // board it hangs on is usually not the one at the drop.
  await carter.forceCommand(`job complete ${gig.path ?? ""}`);
}

/**
 * Where a gig's goods go: the destination's room, and — when the
 * destination is a fixture rather than the place itself — the words that
 * put a thing on or in it (`on bench`). `null` when the destination is a
 * thing that is not standing anywhere live (nothing to deliver to).
 */
function destinationOf(path: string): { room: string; onto: string | null } | null {
  const live = StuffApi.findAllByTemplatePath(path)[0] ?? null;
  if (!live || !MixinApi.isContainable(live)) return { room: path, onto: null };
  const room = live.getContainer()?.getTemplatePath() ?? '';
  const kw = keywordOf(live);
  if (room === '' || !kw) return null;
  const prep = MixinApi.isPlacing(live) ? 'on' : 'in';
  return { room, onto: `${prep} ${CommandLineApi.word(kw)}` };
}

/**
 * Walk or drive to `path` on `lane`, one `Journey`.
 *
 * ⚠ Returns false when there is no route: **blocked means blocked**, and
 * auto-replanning around it would hide the geography this whole build
 * exists to make real. The carter simply does not do that job this beat,
 * and the gig stays on the board for somebody who can.
 */
async function travel(
  carter: Carter,
  path: string,
  lane: string,
  gates: readonly Gate[],
  walk: OnFoot,
): Promise<boolean> {
  if (await journey(carter, path, lane, walk)) return true;
  // ⭐ No road: a TPA leg, if the house named one (eternal-city D15).
  const here = carter.getContainer()?.getTemplatePath() ?? '';
  const gate = gates.find((g) => within(here, g.from) && within(path, g.to));
  if (!gate) return false;
  if (!(await journey(carter, gate.at, lane, walk))) return false;
  if (gate.enter !== '') {
    await carter.forceCommand(`go ${CommandLineApi.word(gate.enter)}`);
  }
  await carter.forceCommand('tpa register');
  await carter.forceCommand('wallet use house');
  await carter.forceCommand(`teleport ${CommandLineApi.word(gate.stop)}`);
  const landed = carter.getContainer();
  if (landed && MixinApi.isExitable(landed)) await carter.forceCommand('go out');
  if (within(carter.getContainer()?.getTemplatePath() ?? '', gate.from)) return false;
  return journey(carter, path, lane, walk);
}

/**
 * One `journey`; true when it arrived.
 *
 * ⭐ **On foot when there is nothing to drive** (money-sweep W9). `journey`
 * is a VEHICLE's verb — a wagon, a dray or a barge affords it to whoever
 * stands beside it or rides in it — so a carter with no vehicle in reach
 * (Market Street Carriers' carter: the street has no road for a wagon)
 * was told *unknown verb* and never left the Trade Court, and the bar's
 * orders were never covered. He walks instead, a `go` at a time over a
 * planned route (`ctx.goTo`, the walk every walking brain shares). A
 * carter WITH a vehicle still journeys, and blocked still means blocked:
 * he does not abandon the wagon to walk around a road that is not there.
 */
async function journey(carter: Carter, path: string, lane: string, walk: OnFoot): Promise<boolean> {
  if (path === '') return false;
  const here = carter.getContainer()?.getTemplatePath() ?? '';
  if (here === path) return true;
  if (!hasVehicle(carter)) {
    await walk(path);
    return carter.getContainer()?.getTemplatePath() === path;
  }

  // ⭐⭐ **The verb plans; the brain does not pre-check.** This used to
  // call `LaneCatalogue.planRoute` and THROW THE RESULT AWAY — a
  // feasibility probe whose only effect was to decide whether to
  // bother issuing the command, using a search the command was about
  // to run again. Two searches, two chances to disagree, and the
  // disagreement would read as a carter who refused a gig it could
  // have covered.
  //
  // ⚠ `via` is optional now and this passes it only when the gig's
  // config named one. Without it `journey` plans over the vehicle's
  // whole mode graph, so a carter is no longer confined to whichever
  // lane somebody wrote in a config file — which is what let the home
  // leg hard-code `'city'` and still work by accident.
  const command =
    lane.length > 0 ? `journey to ${path} via ${lane}` : `journey to ${path}`;
  await carter.forceCommand(command);
  return carter.getContainer()?.getTemplatePath() === path;
}

/**
 * A vehicle in reach — one he rides in, or one standing beside him: what
 * affords `journey`. By the transport pack's marker string (the shipped
 * pack-to-pack narrowing), so this brain still imports nothing of it.
 */
function hasVehicle(carter: Carter): boolean {
  const where = carter.getContainer();
  if (!where) return false;
  if (MixinApi.isActive(where, VEHICULAR_MIXIN)) return true;
  return where.getContents().some((s) => MixinApi.isActive(s as Stuff, VEHICULAR_MIXIN));
}

/** Whether `path` is the extent `extent` or under it. */
function within(path: string, extent: string): boolean {
  return extent !== '' && (path === extent || path.startsWith(`${extent}/`));
}

/**
 * Buy what the gig names, here, as the carrier's house — the supply
 * leg's first act.
 *
 * A gig bound to a KIND is one unit. A gig bound to a CATEGORY names a
 * measure (*6 litres of gin*), so he buys units of the first good on the
 * counter that answers the condition until what he holds meets the
 * measure — bounded by {@link MAX_UNITS}, and stopping the moment a buy
 * leaves nothing new in his hands (out of stock, the house cannot pay,
 * or he cannot carry another). Returns what he bought.
 */
async function buyAtOrigin(
  carter: Carter,
  gig: ContractRecord,
): Promise<(Stuff & Containable)[]> {
  const data = gig.clause?.condition;
  if (!data) return [];
  const condition = new Condition(data);
  const here = carter.getContainer();
  if (!here || !MixinApi.isContainer(here)) return [];
  // The goods for sale: loose in the room, or on a counter in it.
  const forSale: Stuff[] = [];
  for (const s of here.getContents() as Stuff[]) {
    forSale.push(s);
    if (MixinApi.isConsignmentShelf(s) && MixinApi.isContainer(s)) {
      forSale.push(...(s.getContents() as Stuff[]));
    }
  }
  const item = data.item;
  const exemplar =
    item.kind === 'template'
      ? forSale.find((s) => s.getTemplatePath() === item.path)
      : forSale.find((s) => condition.matchesItem(s));
  if (!exemplar) return [];
  const wanted = exemplar.getTemplatePath() ?? '';
  // The keyword that names THIS good among the others on the counter —
  // a bag of limes and a bag of lemons are both a `bag`.
  const kw = distinctKeyword(exemplar, forSale);
  if (!kw || wanted === '') return [];

  const target = data.item.kind === 'category' ? condition.countOf() : 1;
  const bought: (Stuff & Containable)[] = [];
  let held = 0;
  await carter.forceCommand('wallet use house');
  while (held < target && bought.length < MAX_UNITS) {
    await carter.forceCommand(`buy ${CommandLineApi.word(kw)}`);
    const got = (carter.getContents() as Stuff[]).find(
      (s) =>
        s.getTemplatePath() === wanted &&
        MixinApi.isContainable(s) &&
        !bought.includes(s as Stuff & Containable),
    );
    if (!got || !MixinApi.isContainable(got)) break;
    bought.push(got);
    held += data.item.kind === 'category' ? measureOf(got, data.item) : 1;
  }
  return bought;
}

/**
 * How much of a category line one bought unit is, in the line's unit —
 * what a hauler reads off the label (a 0.75 L bottle, a bag of ten, a
 * 5 kg bag of ice). It decides only WHEN TO STOP BUYING; whether the
 * delivery holds is the contract's own count at turn-in.
 */
function measureOf(
  thing: Stuff,
  item: Extract<ConditionData['item'], { kind: 'category' }>,
): number {
  if (item.unit === 'count') {
    if (MixinApi.isStackable(thing)) return thing.getQuantity();
    // A bag of ten limes is ten limes: count what is inside that names it.
    if (MixinApi.isContainer(thing)) {
      const inside = (thing.getContents() as Stuff[]).filter((s) =>
        new Condition({ template: 'supply', item, destinationPath: '' }).matchesItem(s),
      ).length;
      if (inside > 0) return inside;
    }
    return 1;
  }
  if (!MixinApi.isBulkable(thing) || !thing.hasInteriorBulk()) return 0;
  const litres = thing.getBulkAmount('interior').rawValue();
  if (item.unit === 'L') return litres;
  const density = thing.getBulkMaterial('interior')?.getDensity().rawValue() ?? 1000;
  return (litres / 1000) * density;
}

/** A keyword of `thing` that no other kind of good in `among` answers to. */
function distinctKeyword(thing: Stuff, among: readonly Stuff[]): string | null {
  if (!MixinApi.isPerceptible(thing)) return null;
  const path = thing.getTemplatePath();
  const others = among.filter(
    (s) => s.getTemplatePath() !== path && MixinApi.isPerceptible(s),
  );
  const words = [thing.getPrimaryKeyword(), ...thing.getKeywords()].filter(
    (w): w is string => typeof w === 'string' && w.length > 0,
  );
  return (
    words.find(
      (w) =>
        !others.some(
          (o) =>
            MixinApi.isPerceptible(o) &&
            (o.getPrimaryKeyword() === w || o.getKeywords().includes(w)),
        ),
    ) ?? null
  );
}

/** The consignment this gig is about, standing at the origin. */
function crateFor(carter: Carter, gig: ContractRecord): (Stuff & Containable) | null {
  const here = carter.getContainer();
  if (!here || !MixinApi.isContainer(here)) return null;
  const condition = gig.clause?.condition;
  if (!condition) return null;
  // ⚠ `Condition.matchesItem` — never a re-implementation. This was a
  // FOURTH copy of "does this thing satisfy that condition", beside the
  // par sheet's, the keeper's and the contract's, and copies of that
  // question have been wrong in two different ways in this build alone.
  for (const thing of here.getContents() as Stuff[]) {
    if (!MixinApi.isContainable(thing)) continue;
    if (new Condition(condition).matchesItem(thing)) {
      return thing as Stuff & Containable;
    }
  }
  return null;
}

function keywordOf(thing: Stuff): string | null {
  if (!MixinApi.isPerceptible(thing)) return null;
  return thing.getPrimaryKeyword() || thing.getKeywords()[0] || null;
}

/**
 * ⭐ `haulage.gigWindowGameHours` — **the window IS the labor market.**
 * Too short and nobody ever sees a job; too long and a bar runs dry
 * waiting for somebody who was never coming.
 */
function windowGameHours(): number {
  try {
    const raw = AppApi.setting(AppSettingKeys.haulageGigWindowGameHours);
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) && n > 0 ? n : DEFAULT_WINDOW_GAME_HOURS;
  } catch {
    return DEFAULT_WINDOW_GAME_HOURS;
  }
}

/** The `gates:` config, entries missing a required word dropped. */
function gateList(raw: unknown): Gate[] {
  if (!Array.isArray(raw)) return [];
  const out: Gate[] = [];
  for (const g of raw) {
    if (!g || typeof g !== 'object') continue;
    const r = g as Record<string, unknown>;
    const word = (k: string): string => (typeof r[k] === 'string' ? (r[k] as string) : '');
    const gate = { from: word('from'), to: word('to'), at: word('at'), enter: word('enter'), stop: word('stop') };
    if (gate.from && gate.to && gate.at && gate.stop) out.push(gate);
  }
  return out;
}

function stringList(raw: unknown): string[] {
  return Array.isArray(raw)
    ? raw.filter((v): v is string => typeof v === 'string' && v.length > 0)
    : [];
}

function positiveInt(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0
    ? Math.floor(v)
    : fallback;
}
