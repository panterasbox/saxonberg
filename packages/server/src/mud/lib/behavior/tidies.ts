/**
 * `tidies` brain — ⭐⭐ **a keeper's round** (sanitation N14, D27): the
 * cleaner seat's duty. The keeper walks an authored round of ways, and in
 * each place it stands does what is due there, one act a beat, through the
 * objects' own methods, speaking the line the room sees:
 *
 * 1. hands over what it carries — a good it found left on a floor into the
 *    lost-and-found box (`checkIn`, held for its owner), the house's
 *    glasses back to the bar;
 * 2. notes a broken toilet, once a breakage (*notes the toilet is broken and
 *    tells Dave.*) — it does not repair it;
 * 3. cleans what the place says is past its norm (`Commons.past`) with
 *    the place's own water — the floor (*mops the restroom floor.*), a toilet,
 *    a basin — never in a stall somebody is in;
 * 4. restocks an empty holder or dish from what it carries (*restocks the
 *    paper.*), and takes what it lacks from the house's store when it passes;
 * 5. collects the house's empty glasses (*collects the empty glasses.*) and
 *    anything of somebody's left on a floor they are not standing by
 *    (*carries a scarf to the lost-and-found box.*);
 * 6. with nothing due for its `dwell`, takes the next way of its round.
 *
 * ⭐ **It stands down while another holder of its seat is on shift**
 * (`isSeatManned(seat, besides)`): a player who takes the second place does
 * the same work with the same verbs, and the keeper resumes when they clock
 * off. ⭐ Not presence-gated: a restroom nobody is in is still kept.
 *
 * config — every word and place is the row's:
 *  - `house`, `seat`: the seat that lends this duty (who else holds it);
 *  - `round`: the ways of the round, in order (the lounge's are wired at
 *    runtime by its warren, so the round is its ways, not a planned walk);
 *  - `dwell`: game seconds to stay in a place with nothing due;
 *  - `store`: where the house keeps what it restocks with (the back bar);
 *  - `bar`: the place the house's glasses go back to, set down where its
 *    bar staff bus them (`restocks`' bussing beat);
 *  - `lostAndFound`: the box a left good is held in for its owner;
 *  - `supplies`: `{ holder, category, take, line? }` — the holder row, the
 *    material tag that fills it, how many to take, and the room's line;
 *  - `lines`: `mop`, `glasses`, `carry` (`{{ thing }}`), `broken`.
 */

import type { EngagementSlot } from '../activity/Engaged';
import type { BrainContext, BrainStatics } from './brain';
import type { TaskKind } from './Urgency';
import { Urgency } from './Urgency';
import type { Stuff } from '../stuff/Stuff';
import type { Container } from '../spatial/Container';
import type { Containable } from '../spatial/Containable';
import type { Soilable, WashSpec } from '../cleanliness/Soilable';
import { Commons } from '../cleanliness/Commons';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { ContainmentApi } from '../../api/containment';
import { CraftingApi } from '../../api/crafting';
import { WorldClockApi } from '../../api/worldclock';

/** A water source that names no hardness — the wash's own reading of "unknown" (°dH). */
const UNKNOWN_HARDNESS_DGH = 8;

/** One supply a holder takes, as the row says it. */
interface SupplySpec {
  holder: string;
  category: string;
  take: number;
  line: string;
}

/** The round's runtime scratch — not persisted (P32: a restart begins the round again). */
interface RoundState {
  step: number;
  at: string;
  arrivedS: number;
  noted: string[];
  wants: string[];
  /** Surfaces washed in this visit — one wash each, so a stain a wash cannot lift is not mopped every beat. */
  washed: string[];
}

type Keeper = Stuff & Container & Containable;

export const brain = class {
  static label = 'tidies';
  static kind: TaskKind = 'work';
  static summary =
    'Walks a round of the places its seat keeps: cleans what is past the place’s norm, restocks ' +
    'holders from the house’s store, takes the house’s glasses back and left things to the ' +
    'lost-and-found box, and notes a broken toilet. Stands down while a colleague holds the seat.';
  static claims: readonly EngagementSlot[] = ['hands', 'body'];
  static presenceGated = false;
  static ambient = false;

  static urgency(ctx: BrainContext): Urgency {
    const host = ctx.host;
    if (!MixinApi.isContainer(host) || !MixinApi.isContainable(host)) return new Urgency('idle');
    const house = typeof ctx.config.house === 'string' ? StuffApi.findByTemplatePath(ctx.config.house) : null;
    const seat = typeof ctx.config.seat === 'string' ? ctx.config.seat : '';
    // ⭐ Somebody else is keeping it: stand down until they clock off.
    if (house && MixinApi.isOrganization(house) && seat !== '' && house.isSeatManned(seat, host)) {
      return new Urgency('idle');
    }
    return new Urgency('wanted');
  }

  static async act(ctx: BrainContext): Promise<void> {
    const host = ctx.host;
    if (!MixinApi.isContainer(host) || !MixinApi.isContainable(host)) return;
    const keeper = host as Keeper;
    const room = keeper.getContainer();
    if (!room || !MixinApi.isContainer(room)) return;
    const state = stateOf(ctx, room);
    if (await handOver(ctx, keeper, room)) return;
    if (await noteBroken(ctx, room, state)) return;
    if (await clean(ctx, keeper, room, state)) return;
    if (restock(ctx, keeper, room, state)) return;
    if (await fetchSupplies(ctx, keeper, room, state)) return;
    if (await collect(ctx, keeper, room)) return;
    await moveOn(ctx, state);
  }
} satisfies BrainStatics;

/** The round's scratch, with the arrival stamped when the place changed. */
function stateOf(ctx: BrainContext, room: Stuff): RoundState {
  const s = ctx.state as Partial<RoundState>;
  const nowS = WorldClockApi.getNow().rawValue();
  if (s.at !== room.stuffId) {
    s.at = room.stuffId;
    s.arrivedS = nowS;
    s.washed = [];
  }
  s.washed ??= [];
  s.step ??= 0;
  s.noted ??= [];
  s.wants ??= [];
  return s as RoundState;
}

function lineOf(ctx: BrainContext, key: string): string {
  const lines = ctx.config.lines;
  const v = lines && typeof lines === 'object' ? (lines as Record<string, unknown>)[key] : undefined;
  return typeof v === 'string' ? v : '';
}

function say(ctx: BrainContext, text: string): void {
  if (text !== '') ctx.emoteFree(text);
}

/** A path's standing thing, when it stands in `room`. */
function standingIn(path: unknown, room: Stuff): Stuff | null {
  if (typeof path !== 'string' || path === '') return null;
  const thing = StuffApi.findByTemplatePath(path);
  if (!thing) return null;
  const where = MixinApi.isContainable(thing) ? thing.getEnclosingPlace() : null;
  return where === room ? thing : null;
}

/** The things in `room` and in each stall nobody is in. */
async function within(room: Stuff & Container): Promise<Stuff[]> {
  const { default: Booth } = await import('../../platform/thing/Booth');
  const out: Stuff[] = [];
  for (const c of room.getContents()) {
    out.push(c);
    if (c instanceof Booth && !c.getContents().some((t) => t.isAgent())) out.push(...c.getContents());
  }
  return out;
}

/** 1 — what it carries goes where it belongs, when it stands there. */
async function handOver(ctx: BrainContext, keeper: Keeper, room: Stuff): Promise<boolean> {
  const box = standingIn(ctx.config.lostAndFound, room);
  const atBar = isBar(ctx, room);
  for (const item of keeper.getContents()) {
    if (!MixinApi.isContainable(item) || !MixinApi.isChattel(item)) continue;
    if (atBar && isHouseGlass(ctx, item) && MixinApi.isContainer(room)) {
      ContainmentApi.move(item, room);
      return true;
    }
    const owner = item.stampedOwner();
    if (box && MixinApi.isHeldGoodsShelf(box) && owner?.kind === 'player') {
      // Held for its owner; the box's book says the keeper left it (W8 D94).
      await box.checkIn(item, keeper, { ticket: false });
      return true;
    }
  }
  return false;
}

/** 2 — a broken toilet, noted once a breakage. */
async function noteBroken(ctx: BrainContext, room: Stuff & Container, state: RoundState): Promise<boolean> {
  const { default: Toilet } = await import('../../platform/thing/Toilet');
  for (const t of await within(room)) {
    if (!(t instanceof Toilet)) continue;
    const noted = state.noted.includes(t.stuffId);
    if (!t.isBroken()) {
      if (noted) state.noted = state.noted.filter((id) => id !== t.stuffId);
      continue;
    }
    if (noted) continue;
    state.noted.push(t.stuffId);
    say(ctx, lineOf(ctx, 'broken'));
    return true;
  }
  return false;
}

/** 3 — one surface past the place's norm, washed with the place's water. */
async function clean(ctx: BrainContext, keeper: Keeper, room: Stuff & Container, state: RoundState): Promise<boolean> {
  const { default: Location } = await import('../place/Location');
  if (!(room instanceof Location)) return false;
  const past = await new Commons(room).past();
  if (past.length === 0) return false;
  const reachable = new Set((await within(room)).map((t) => t.stuffId));
  const floor = room.getFloor() as unknown as Stuff | null;
  // One wash a surface a visit, and never one its own kind refuses (an earth
  // floor is strewn and swept, not washed — cleanliness D15).
  const target = past.find(
    (t) => (t === floor || reachable.has(t.stuffId)) && !state.washed.includes(t.stuffId) && t.washRefusal() === null,
  );
  if (!target) return false;
  const spec = await waterHere(keeper, room);
  if (spec === null) return false;
  state.washed.push(target.stuffId);
  CraftingApi.wash({ items: [target as Stuff & Soilable], spec });
  if (target === floor) say(ctx, lineOf(ctx, 'mop'));
  return true;
}

/** The place's own water, as a wash takes it — `null` when there is none. */
async function waterHere(keeper: Keeper, room: Stuff & Container): Promise<Omit<WashSpec, 'coWashed'> | null> {
  for (const c of room.getContents()) {
    if (!MixinApi.isWaterDrawable(c)) continue;
    const drawn = await c.drawWaterFor(keeper);
    if (!drawn.ok) continue;
    return {
      waterK: drawn.facts.draw.temperatureK,
      hardnessDgh: drawn.facts.draw.hardnessDgh ?? UNKNOWN_HARDNESS_DGH,
      cleansers: [],
      effort: 1,
      by: keeper,
    };
  }
  return null;
}

function supplies(ctx: BrainContext): SupplySpec[] {
  const raw = Array.isArray(ctx.config.supplies) ? (ctx.config.supplies as unknown[]) : [];
  const out: SupplySpec[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const { holder, category, take, line } = r as Record<string, unknown>;
    if (typeof holder !== 'string' || typeof category !== 'string') continue;
    out.push({
      holder,
      category,
      take: typeof take === 'number' && take > 0 ? Math.floor(take) : 1,
      line: typeof line === 'string' ? line : '',
    });
  }
  return out;
}

function isOf(item: Stuff, category: string): boolean {
  return MixinApi.isTangible(item) && (item.getMaterial()?.hasTag(category) ?? false);
}

/** 4 — an empty holder filled from what it carries; what it lacks, wanted. */
function restock(ctx: BrainContext, keeper: Keeper, room: Stuff & Container, state: RoundState): boolean {
  for (const supply of supplies(ctx)) {
    const holders = room.getContents().flatMap((c) => [c, ...(MixinApi.isContainer(c) && !c.getContents().some((t) => t.isAgent()) ? c.getContents() : [])]);
    for (const holder of holders) {
      if (holder.getIdentityPath() !== supply.holder || !MixinApi.isContainer(holder)) continue;
      if (holder.getContents().some((t) => isOf(t, supply.category))) continue;
      const stock = keeper.getContents().find((t) => isOf(t, supply.category));
      if (!stock || !MixinApi.isContainable(stock)) {
        if (!state.wants.includes(supply.category)) state.wants.push(supply.category);
        continue;
      }
      ContainmentApi.move(stock, holder);
      say(ctx, supply.line);
      return true;
    }
  }
  return false;
}

/** 4b — at the store, take one of each wanted supply. */
async function fetchSupplies(ctx: BrainContext, keeper: Keeper, room: Stuff, state: RoundState): Promise<boolean> {
  const store = standingIn(ctx.config.store, room);
  if (!store || !MixinApi.isPlacing(store) || state.wants.length === 0) return false;
  let took = false;
  for (const supply of supplies(ctx)) {
    if (!state.wants.includes(supply.category)) continue;
    const stock = store.getPlaced().find((t) => isOf(t, supply.category));
    if (!stock || !MixinApi.isContainable(stock)) continue;
    if (!holds(keeper, stock)) continue;
    const part =
      MixinApi.isStackable(stock) && stock.getQuantity() > supply.take ? await stock.split(supply.take) : stock;
    if (!MixinApi.isContainable(part)) continue;
    ContainmentApi.move(part, keeper);
    state.wants = state.wants.filter((c) => c !== supply.category);
    took = true;
  }
  return took;
}

/** Would the keeper's hands take `thing` (not set it straight down again)? */
function holds(keeper: Keeper, thing: Stuff): boolean {
  if (!MixinApi.isContainable(thing)) return false;
  return !MixinApi.isCarrying(keeper) || keeper.wouldSetDown(thing) === null;
}

/** Is `room` the bar the house's glasses go back to? */
function isBar(ctx: BrainContext, room: Stuff): boolean {
  return typeof ctx.config.bar === 'string' && room.getTemplatePath() === ctx.config.bar;
}

/** Is `item` one of the house's empty glasses (a vessel of a par category)? */
function isHouseGlass(ctx: BrainContext, item: Stuff): boolean {
  if (!MixinApi.isVesselKind(item) || !MixinApi.isBulkable(item) || !item.isBulkEmpty('interior')) return false;
  const house = typeof ctx.config.house === 'string' ? StuffApi.findByTemplatePath(ctx.config.house) : null;
  if (!house || !MixinApi.isBusiness(house)) return false;
  const category = item.getCategory();
  return house.getParLines().some((l) => l.category === category);
}

/** 5 — the house's glasses, then somebody's left thing, picked up. */
async function collect(ctx: BrainContext, keeper: Keeper, room: Stuff & Container): Promise<boolean> {
  const loose = room
    .getContents()
    .filter((t) => !t.isAgent() && MixinApi.isContainable(t) && !t.isFixedInPlace() && MixinApi.isChattel(t));
  // Not where they go back to: the bar's own glasses are its staff's to bus.
  if (!isBar(ctx, room)) {
    // ⭐ Only what the keeper's hands will hold (sanitation W10): a glass it
    // could not hold was set down again, and collected again the next beat —
    // a keeper going round in a circle on the spot.
    const glasses = loose.filter((t) => isHouseGlass(ctx, t) && holds(keeper, t));
    if (glasses.length > 0) {
      for (const g of glasses) {
        if (!MixinApi.isContainable(g) || !holds(keeper, g)) break;
        ContainmentApi.move(g, keeper);
      }
      say(ctx, lineOf(ctx, 'glasses'));
      return true;
    }
  }
  const present = new Set(room.getContents().filter((t) => t.isAgent()).map((t) => t.getIdentityPath()));
  for (const item of loose) {
    if (!MixinApi.isChattel(item) || !MixinApi.isContainable(item) || isHouseGlass(ctx, item)) continue;
    const owner = item.stampedOwner();
    // Left — its owner is not standing by it.
    if (owner?.kind !== 'player' || present.has(owner.templatePath) || !holds(keeper, item)) continue;
    const what = item.presentationPhrase().indefinite();
    ContainmentApi.move(item, keeper);
    say(ctx, lineOf(ctx, 'carry').replace('{{ thing }}', what));
    return true;
  }
  return false;
}

/** 6 — nothing due for its dwell: the next way of the round. */
async function moveOn(ctx: BrainContext, state: RoundState): Promise<void> {
  const round = Array.isArray(ctx.config.round) ? (ctx.config.round as unknown[]).filter((d): d is string => typeof d === 'string') : [];
  if (round.length === 0) return;
  const dwell = typeof ctx.config.dwell === 'number' && ctx.config.dwell >= 0 ? ctx.config.dwell : 0;
  if (WorldClockApi.getNow().rawValue() - state.arrivedS < dwell) return;
  const dir = round[state.step % round.length]!;
  // ⭐ A way refused here is skipped, and tried again next time round
  // (sanitation W10): the round's place in it is runtime (P32), so a keeper
  // restored in the lounge held on its first way — `south`, the bar's — and
  // never moved again.
  await ctx.go(dir);
  state.step = (state.step + 1) % round.length;
}
