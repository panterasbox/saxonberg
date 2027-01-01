/**
 * `caters` brain — ⭐⭐ **a cook who takes food out to people**:
 * the cook seat's duty. Nobody orders. A room of the warren it
 * serves with somebody in it and no pie is *owed* one, and the cook bakes the
 * next in turn, walks it there and sets it down.
 *
 * One beat does the first of these that applies:
 *
 * 1. a pie in hand goes to the nearest room owed one and is set on its table;
 *    if nobody is owed one any more, back to the kitchen counter; a stale one
 *    goes in the bin;
 * 2. a pie of its own gone stale in a room is carried off to the bin;
 * 3. a room is owed a pie: bake, and take it out;
 * 4. ⭐ the house's own are owed theirs, once in `houseEveryS`: bake, and leave
 *    it on the kitchen counter, free as any other. The hungry of the house find it
 *    there themselves (`Patron.setOutAtWork`). While one there is still good he bakes
 *    no second, and he takes it to no room.
 *
 * ⭐ **The restroom comes first.** While the places in `first` are past what
 * the house keeps them to, this asks for nothing and the cleaning seat has the
 * body. ⚠ But not for ever: a stain a wash cannot lift would starve the lounge,
 * so after `patienceS` one pie goes out all the same. A pie already in hand is
 * delivered before anything.
 *
 * ⭐ **Which pie is decided in one place** ({@link dishesInTurn}), and it reads
 * nobody: no palate, no culture, no person. It is given the room, so the
 * lounge's own build can answer by the room later. One he has not the makings
 * of is passed over, and waits for its turn to come round again.
 *
 * ⭐ **Nothing to bake with is nothing to say.** What the kitchen lacks comes
 * off the house's shelf, what has turned there is thrown out so the house sees
 * it is short, and when the shelf is bare no pie comes until a delivery does.
 * It tries again after `retryS`.
 *
 * It cooks and walks by the verbs a player uses, so what it can make is what
 * its dossier says it can, and a room sees what it would see of anybody.
 *
 * config — every word and place is the row's:
 *  - `kitchen`, `counter`, `bin`: where it bakes, where it puts things down,
 *    and where what is past eating goes;
 *  - `store`: the house's shelf (the back bar) the kitchen is stocked from, in
 *    the place `bar`, which the warren's rooms open off;
 *  - `serves`: the warren whose rooms are owed; `setsOn`: the table's row;
 *  - `dishes`: `{ recipe, by }`, in turn: the recipe, and the command that makes
 *    it (`cook pizza with olives`); `prepares`: `{ want, by, liters }`, what a
 *    dish is made of that is itself made, and how much one dish takes;
 *  - `leaven`: `{ into, from, amount }`: a splash of this into that once made;
 *  - `pantry`: what the kitchen works from, by material tag, and the kilograms it
 *    should have of each before it bakes again; `house`: whose shelf it comes off;
 *  - `first`, `patienceS`, `retryS`, `staleAfterS`: game seconds;
 *  - `houseEveryS`: how often the house's own get one; absent, never;
 *  - `lines`: `serves` (`{{ dish }}`, `{{ table }}`).
 */

import type { EngagementSlot } from '../activity/Engaged';
import type { BrainContext, BrainStatics } from './brain';
import type { TaskKind } from './Urgency';
import { Urgency } from './Urgency';
import type { Stuff } from '../stuff/Stuff';
import type { Container } from '../spatial/Container';
import type { Containable } from '../spatial/Containable';
import type { Placing } from '../spatial/Placing';
import type { Bulkable } from '../bulk/Bulkable';
import type { CommandGiver } from '../command/CommandGiver';
import type { Portioned } from '../craft/Portioned';
import type { Crafted } from '../craft/Crafted';
import { Commons } from '../cleanliness/Commons';
import { Warren } from '../place/Warren';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { ContainmentApi } from '../../api/containment';
import { CraftingApi } from '../../api/crafting';
import { WorldClockApi } from '../../api/worldclock';

type Cook = Stuff & Container & Containable & CommandGiver;
type Room = Stuff & Container;
type Pie = Stuff & Containable & Portioned & Crafted;

interface Dish {
  recipe: string;
  /** What the cook types to make it. */
  by: string;
}

/** Something a dish takes that is made first: how much one dish takes of it, and what makes it. */
interface Preparation {
  want: string;
  by: string;
  liters: number;
}

/** Runtime scratch, never persisted: a restart begins the turn again at the first pie. */
interface CookState {
  /** Where in `dishes` the turn has come to: the one after the last he baked. */
  turn?: number;
  /** Short of an input: not again before this, game seconds. */
  retryAtS?: number;
  /** Since when it has stood aside for the restroom, game seconds. */
  asideSinceS?: number;
  /** When he last left one for the house's own, game seconds, and which it was. */
  houseAtS?: number;
  housePie?: string;
  /** An errand is under way: a second beat starts none beside it. */
  busy?: boolean;
}

/** The farthest an errand goes: the restroom, the lounge, the bar, the kitchen, and a room off the lounge. */
const MOST_STEPS = 6;
/** How often one bake may go back for something it was short of. */
const MOST_TRIES = 6;

export const brain = class {
  static label = 'caters';
  static kind: TaskKind = 'work';
  static summary =
    'Bakes the next dish in turn for a room that has people in it and none, walks it there and sets it ' +
    'down, leaves the house its own now and then, and carries off one gone stale. Stands aside while the places its house keeps first need seeing to.';
  static claims: readonly EngagementSlot[] = ['hands', 'body'];
  static produces: readonly string[] = ['food'];
  static consumes: readonly string[] = ['stock'];
  static presenceGated = false;
  static ambient = false;

  static async urgency(ctx: BrainContext): Promise<Urgency> {
    const cook = cookOf(ctx);
    if (!cook) return new Urgency('idle');
    const state = ctx.state as CookState;
    if (state.busy || pieInHand(ctx, cook)) return new Urgency('critical');
    if (await standsAside(ctx, state)) return new Urgency('idle');
    if (staleIn(ctx, cook) !== null) return new Urgency('pressing');
    if (nowS() < (state.retryAtS ?? 0)) return new Urgency('idle');
    return new Urgency(owedRooms(ctx, cook).length > 0 || houseIsOwed(ctx, state) ? 'pressing' : 'idle');
  }

  static async act(ctx: BrainContext): Promise<void> {
    const cook = cookOf(ctx);
    const state = ctx.state as CookState;
    if (!cook || state.busy) return;
    state.busy = true;
    try {
      const held = pieInHand(ctx, cook);
      if (held) return await carry(ctx, cook, held);
      const stale = staleIn(ctx, cook);
      if (stale) return await clear(ctx, cook, stale);
      const room = owedRooms(ctx, cook)[0] ?? null;
      if (room === null && !houseIsOwed(ctx, state)) return;
      const pie = await bake(ctx, cook, room);
      if (pie) await carry(ctx, cook, pie);
    } finally {
      state.busy = false;
    }
  }
} satisfies BrainStatics;

// ───────────────────────── what is owed ─────────────────────────

/**
 * ⭐ Which pie: the next in turn, then the ones after it for want of the makings, whoever
 * is in `room` (`null` for the house's own). The one place that is decided. It takes the
 * room so that what a pie means there can be read later; it means nothing now.
 */
function dishesInTurn(dishes: readonly Dish[], _room: Room | null, turn: number): Dish[] {
  return dishes.map((_, i) => dishes[(turn + i) % dishes.length]!);
}

/** ⭐ Are the house's own owed one: none left in a while, and none in the kitchen anybody would eat? */
function houseIsOwed(ctx: BrainContext, state: CookState): boolean {
  const everyS = positive(ctx.config.houseEveryS);
  if (everyS === 0 || (state.houseAtS !== undefined && nowS() - state.houseAtS < everyS)) return false;
  const kitchen = typeof ctx.config.kitchen === 'string' ? StuffApi.findByTemplatePath(ctx.config.kitchen) : null;
  return !(kitchen && MixinApi.isContainer(kitchen) && kitchen.getContents().some((t) => isPie(ctx, t) && isGood(t) && isHis(ctx.host, t)));
}

/** Some of it left, and none of it turned: how long it has stood is nothing to somebody hungry. */
function isGood(pie: Pie): boolean {
  return pie.getPortionsLeft() > 0 && !hasTurned(pie);
}

/** The rooms with somebody in them and no pie fit to eat, the nearest first: the one it is in, the first room, the rest. */
function owedRooms(ctx: BrainContext, cook: Cook): Room[] {
  const warren = warrenOf(ctx);
  if (!warren) return [];
  const here = cook.getContainer();
  const far = (r: Room): number => (r === here ? 0 : warren.isCurrentHost(r) ? 1 : 2);
  return warren
    .getMembers()
    .filter((r) => r.getContents().some(eats) && !r.getContents().some((t) => isPie(ctx, t) && isGood(t)))
    .sort((a, b) => far(a) - far(b));
}

/** Is this a person who could eat a pie? A made body could not, the cook among them. */
function eats(body: Stuff): boolean {
  return MixinApi.isDining(body) && !(MixinApi.isOrganism(body) && body.isMadeBody());
}

/** One of the dishes this seat makes: a whole, not a slice somebody put down. */
function isPie(ctx: BrainContext, thing: Stuff): thing is Pie {
  if (!MixinApi.isPortioned(thing) || !MixinApi.isCrafted(thing) || !MixinApi.isContainable(thing)) return false;
  if (thing.getPortions() < 2) return false;
  const made = thing.getRecipe();
  return dishesOf(ctx).some((d) => CraftingApi.recipes().getRecipeAt(d.recipe)?.getRecipeId() === made);
}

/**
 * ⭐ Is it his to take up and hand out: titled to nobody, or to him, or of his own
 * making and no other person's? A pie somebody left in the kitchen is theirs.
 */
function isHis(cook: Stuff, pie: Pie): boolean {
  const owner = MixinApi.isChattel(pie) ? pie.stampedOwner() : null;
  if (owner === null) return true;
  if (owner.kind === 'player') return owner.templatePath === cook.getIdentityPath();
  return pie.getMaker() === cook.getIdentityPath();
}

/** Gone off, and his to throw out whoever made it; or his own, stood too long. Nobody is going to eat it now. */
function isStale(ctx: BrainContext, cook: Cook, pie: Pie): boolean {
  if (!isHis(cook, pie)) return false;
  if (hasTurned(pie)) return true;
  if (pie.getMaker() !== cook.getIdentityPath()) return false;
  const staleAfterS = positive(ctx.config.staleAfterS);
  return staleAfterS > 0 && nowS() - pie.getCraftedAt() > staleAfterS;
}

/** A stale one standing in a room it serves. */
function staleIn(ctx: BrainContext, cook: Cook): { pie: Pie; room: Room } | null {
  for (const room of warrenOf(ctx)?.getMembers() ?? []) {
    for (const thing of room.getContents()) if (isPie(ctx, thing) && isStale(ctx, cook, thing)) return { pie: thing, room };
  }
  return null;
}

/** ⭐ Whether the restroom has it: past its norm, and not yet for longer than anybody would wait. */
async function standsAside(ctx: BrainContext, state: CookState): Promise<boolean> {
  const { default: Location } = await import('../place/Location');
  for (const path of strings(ctx.config.first)) {
    const place = StuffApi.findByTemplatePath(path);
    if (!(place instanceof Location) || (await new Commons(place).past()).length === 0) continue;
    state.asideSinceS ??= nowS();
    const patienceS = positive(ctx.config.patienceS);
    return patienceS === 0 || nowS() - state.asideSinceS < patienceS;
  }
  delete state.asideSinceS;
  return false;
}

// ───────────────────────── carrying ─────────────────────────

function pieInHand(ctx: BrainContext, cook: Cook): Pie | null {
  return cook.getContents().find((t): t is Pie => isPie(ctx, t)) ?? null;
}

/**
 * 1 — to whoever is owed it; else back to the kitchen, onto the counter or into the bin.
 * ⚠ One that came out somebody else's (made of their tomatoes) is not his to give away:
 * set down in a room it was lost property, carried off and brought back for ever.
 */
async function carry(ctx: BrainContext, cook: Cook, pie: Pie): Promise<void> {
  if (isHis(cook, pie) && !isStale(ctx, cook, pie) && pie.getContainer() === cook) {
    const room = owedRooms(ctx, cook)[0];
    if (room) {
      // Refused a way, it holds the pie and tries again.
      if (!(await walkTo(ctx, cook, room))) return;
      // ⚠ They may have left, or been brought one, while it walked.
      if (owedRooms(ctx, cook).includes(room)) return setDown(ctx, cook, room, pie);
      return;
    }
  }
  const kitchen = await kitchenOf(ctx);
  if (!kitchen || !(await walkTo(ctx, cook, kitchen))) return;
  if (isStale(ctx, cook, pie) && (await throwOut(ctx, kitchen, pie))) return;
  const state = ctx.state as CookState;
  if (houseIsOwed(ctx, state)) {
    state.houseAtS = nowS();
    state.housePie = pie.stuffId;
  }
  ContainmentApi.move(pie, surfaceIn(kitchen, ctx.config.counter) ?? kitchen);
  await setOut(cook, pie);
}

/** ⭐ The house gives it away: once it is set down it is nobody's, and anybody's to eat. */
async function setOut(cook: Cook, pie: Pie): Promise<void> {
  if (MixinApi.isChattel(pie)) await pie.setOutBy(cook);
}

async function setDown(ctx: BrainContext, cook: Cook, room: Room, pie: Pie): Promise<void> {
  const state = ctx.state as CookState;
  const table = surfaceIn(room, ctx.config.setsOn);
  ContainmentApi.move(pie, table ?? room);
  delete state.asideSinceS;
  await setOut(cook, pie);
  if (!table || pie.getPlacement()?.host !== table) return;
  const line = lineOf(ctx, 'serves')
    .replace('{{ dish }}', pie.presentationPhrase().indefinite())
    .replace('{{ table }}', table.presentationPhrase().definite());
  if (line !== '') ctx.emoteFree(line);
}

/** 2 — one that has stood too long, picked up as anybody picks a thing up, and thrown out. */
async function clear(ctx: BrainContext, cook: Cook, at: { pie: Pie; room: Room }): Promise<void> {
  if (!(await walkTo(ctx, cook, at.room))) return;
  await cook.executeCommand(`get #${at.pie.stuffId}`);
  if (pieInHand(ctx, cook) === at.pie) await carry(ctx, cook, at.pie);
}

/** Into the bin; `false` when there is none, or it will not take it. */
async function throwOut(ctx: BrainContext, kitchen: Room, thing: Stuff): Promise<boolean> {
  const { default: Midden } = await import('../../platform/thing/Midden');
  const bin = standing(kitchen, ctx.config.bin);
  return bin instanceof Midden && (await bin.takeRefuse(thing)).ok;
}

// ───────────────────────── baking ─────────────────────────

/** 3 — the next pie in turn that he has the makings of, made in the kitchen; `null` when there are none for any. */
async function bake(ctx: BrainContext, cook: Cook, room: Room | null): Promise<Pie | null> {
  const state = ctx.state as CookState;
  const kitchen = await kitchenOf(ctx);
  const dishes = dishesOf(ctx);
  if (!kitchen || dishes.length === 0 || !(await walkTo(ctx, cook, kitchen))) return null;
  // One that came back for want of anybody to eat it is still a pie; the house's own is theirs.
  const ready = (): Pie | undefined =>
    kitchen.getContents().find((t): t is Pie => isPie(ctx, t) && isGood(t) && isHis(cook, t) && !isStale(ctx, cook, t) && t.stuffId !== state.housePie);
  const kept = ready();
  if (kept) return inHand(ctx, cook, kept, room);
  await makeReady(ctx, cook, kitchen);
  for (const dish of dishesInTurn(dishes, room, state.turn ?? 0)) {
    for (let tries = 0; tries < MOST_TRIES; tries++) {
      // The trade's own command, as anybody at that oven would type it.
      await cook.executeCommand(dish.by);
      const made = pieInHand(ctx, cook) ?? ready();
      if (made) {
        state.turn = (dishes.indexOf(dish) + 1) % dishes.length;
        // Hands full, it was set down where he stood.
        return inHand(ctx, cook, made, room);
      }
      // Something made first (the dough, the sauce), else something off the shelf.
      if (await prepare(ctx, cook, kitchen)) continue;
      if (!(await stockUp(ctx, cook, kitchen))) break;
    }
  }
  state.retryAtS = nowS() + (positive(ctx.config.retryS) || 3600);
  return null;
}

/** Taken up to be walked out; one that is going nowhere (`room` null) stays where it stands. */
function inHand(ctx: BrainContext, cook: Cook, pie: Pie, room: Room | null): Pie | null {
  if (room === null) return pie;
  if (pie.getContainer() !== cook) ContainmentApi.move(pie, cook);
  return pieInHand(ctx, cook);
}

/**
 * ⭐ What a dish is made OF and is itself made: the first of `prepares` the
 * kitchen has too little of for one more. `false` when it wanted nothing, or
 * what it wanted could not be made.
 */
async function prepare(ctx: BrainContext, cook: Cook, kitchen: Room): Promise<boolean> {
  for (const { want, by, liters } of preparesOf(ctx)) {
    if (litersOf(kitchen, want) >= liters) continue;
    // Too little for another dish, and standing in the vessel the next is made in.
    for (const left of within(kitchen).filter((t) => isBatchOf(t, want))) await pourAway(ctx, cook, kitchen, left);
    await washUp(cook, kitchen);
    await cook.executeCommand(by);
    for (const held of cook.getContents()) if (isBatchOf(held, want)) ContainmentApi.move(held, surfaceIn(kitchen, ctx.config.counter) ?? kitchen);
    if (litersOf(kitchen, want) < liters) continue;
    const leaven = record(ctx.config.leaven);
    const [culture, made] = [within(kitchen).find((t) => holds(t, String(leaven.from))), within(kitchen).find((t) => isBatchOf(t, want))];
    if (leaven.into === want && culture && made) {
      await cook.executeCommand(`pour #${culture.stuffId} into #${made.stuffId} --amount ${String(leaven.amount)}`);
    }
    return true;
  }
  return false;
}

/** The oven lit, what has turned and what is used up thrown out, and the dishes washed. */
async function makeReady(ctx: BrainContext, cook: Cook, kitchen: Room): Promise<void> {
  for (const fire of kitchen.getContents()) {
    if (MixinApi.isBurner(fire) && !fire.isLit() && fire.fuelRemaining() > 0) await cook.executeCommand(`light #${fire.stuffId}`);
  }
  for (const food of within(kitchen)) if (hasTurned(food)) await throwOut(ctx, kitchen, food);
  // The empty bags. ⚠ An empty bottle is no scrap: the bin will not have it, and it stays.
  const house = typeof ctx.config.house === 'string' ? StuffApi.findByTemplatePath(ctx.config.house) : null;
  const sold = house && MixinApi.isBusiness(house) ? house.getParLines().map((l) => l.exemplar) : [];
  for (const bag of kitchen.getContents()) {
    if (sold.includes(bag.getTemplatePath() ?? '') && isUsedUp(bag)) await throwOut(ctx, kitchen, bag);
  }
  await washUp(cook, kitchen);
}

/** Every dirty empty vessel of the kitchen's, washed at the place's own water. */
async function washUp(cook: Cook, kitchen: Room): Promise<void> {
  const { default: Location } = await import('../place/Location');
  const dirty = within(kitchen).filter(
    (t) =>
      MixinApi.isSoilable(t) &&
      t.soilBand() !== 'clean' &&
      MixinApi.isBulkable(t) &&
      t.isBulkEmpty('interior') &&
      !(MixinApi.isContainable(t) && t.isFixedInPlace()),
  );
  if (dirty.length === 0 || !(kitchen instanceof Location)) return;
  const spec = await new Commons(kitchen).washWater(cook);
  if (spec) CraftingApi.wash({ items: dirty.filter((t) => MixinApi.isSoilable(t)), spec });
}

/** The dregs of a batch, into the bin. */
async function pourAway(ctx: BrainContext, cook: Cook, kitchen: Room, from: Stuff): Promise<void> {
  const bin = standing(kitchen, ctx.config.bin);
  if (bin) await cook.executeCommand(`pour #${from.stuffId} into #${bin.stuffId}`);
}

/**
 * ⭐ What the kitchen has too little of, fetched off the house's shelf: as much as two
 * hands will take. The house sees it gone and orders more; a bare shelf is
 * nothing to say. ⚠ What has turned there comes first, and goes in the bin: left
 * standing it is counted as stock, and nobody ever orders another. `true` when
 * anything came back, so he looks again for what his hands had no room for.
 */
async function stockUp(ctx: BrainContext, cook: Cook, kitchen: Room): Promise<boolean> {
  const lacking = Object.entries(record(ctx.config.pantry))
    .filter(([tag, kg]) => within(kitchen).reduce((sum, t) => sum + kgOf(t, tag), 0) < positive(kg))
    .map(([tag]) => tag);
  const store = typeof ctx.config.store === 'string' ? StuffApi.findByTemplatePath(ctx.config.store) : null;
  if (lacking.length === 0 || !store || !MixinApi.isPlacing(store) || !MixinApi.isContainable(store)) return false;
  const wanted = [true, false].flatMap((off) =>
    lacking.flatMap((tag) => store.getPlaced().find((t) => holdsWithin(t, tag, off)) ?? []),
  );
  const where = store.getContainer();
  if (wanted.length === 0 || !where || !MixinApi.isContainer(where) || !(await walkTo(ctx, cook, where))) return false;
  const took: (Stuff & Containable)[] = [];
  for (const thing of new Set(wanted)) {
    if (thing.getContainer() !== where || (MixinApi.isCarrying(cook) && cook.wouldSetDown(thing) !== null)) continue;
    // One of a heap, not the heap.
    const one = MixinApi.isStackable(thing) && thing.getQuantity() > 1 ? await thing.split(1) : thing;
    if (!MixinApi.isContainable(one)) continue;
    ContainmentApi.move(one, cook);
    took.push(one);
  }
  if (took.length === 0 || !(await walkTo(ctx, cook, kitchen))) return false;
  const counter = surfaceIn(kitchen, ctx.config.counter) ?? kitchen;
  for (const thing of took) if (thing.getContainer() === cook) ContainmentApi.move(thing, counter);
  for (const thing of took) {
    for (const food of [thing, ...(MixinApi.isContainer(thing) ? thing.getContents() : [])]) {
      if (hasTurned(food)) await throwOut(ctx, kitchen, food);
    }
  }
  return true;
}

// ───────────────────────── the ways ─────────────────────────

/** Walk to `to`, a visible step at a time; `true` once it stands there. */
async function walkTo(ctx: BrainContext, cook: Cook, to: Room): Promise<boolean> {
  for (let step = 0; step < MOST_STEPS; step++) {
    const here = cook.getContainer();
    if (here === to) return true;
    const way = here ? wayToward(ctx, here, to) : null;
    if (way === null || !(await ctx.go(way))) return false;
  }
  return cook.getContainer() === to;
}

/**
 * ⭐ The way out of `here` toward `to`. The side rooms are clones of one row, wired to
 * each other as they open, so no route over the map tells them apart: each hangs
 * off the first room, and the first room off the bar.
 */
function wayToward(ctx: BrainContext, here: Stuff, to: Room): string | null {
  if (!MixinApi.isExitable(here)) return null;
  const warren = warrenOf(ctx);
  const rooms: readonly Stuff[] = warren?.getMembers() ?? [];
  const way = (leads: (far: Stuff | null, path: string | null) => boolean): string | null => {
    for (const [direction, exit] of here.getExits()) {
      if (leads(exit.peekDestination(), exit.getDestinationTemplatePath())) return direction;
    }
    return null;
  };
  const toRoom = way((far) => far === to);
  if (toRoom !== null) return toRoom;
  const toBar = way((_far, path) => path === ctx.config.bar);
  const toFirst = way((far) => far !== null && rooms.includes(far) && warren!.isCurrentHost(far as Room));
  // Among the rooms a way goes by the first of them; off them, whichever end is nearer.
  return rooms.includes(to) ? (toFirst ?? toBar) : (toBar ?? toFirst);
}

// ───────────────────────── reading the row and the room ─────────────────────────

function cookOf(ctx: BrainContext): Cook | null {
  const host = ctx.host;
  return MixinApi.isContainer(host) && MixinApi.isContainable(host) && MixinApi.isCommandGiver(host) ? host : null;
}

function warrenOf(ctx: BrainContext): Warren | null {
  const warren = typeof ctx.config.serves === 'string' ? StuffApi.findByTemplatePath(ctx.config.serves) : null;
  return warren instanceof Warren ? warren : null;
}

/** The kitchen, loaded on use: nothing else stands it up. */
async function kitchenOf(ctx: BrainContext): Promise<Room | null> {
  if (typeof ctx.config.kitchen !== 'string') return null;
  const kitchen = await StuffApi.singleton(ctx.config.kitchen);
  return MixinApi.isContainer(kitchen) ? kitchen : null;
}

/** The one thing of the row `path` standing in `room`. */
function standing(room: Room, path: unknown): Stuff | null {
  return room.getContents().find((t) => t.getTemplatePath() === path) ?? null;
}

/** …and that one as something to put things down on. */
function surfaceIn(room: Room, path: unknown): (Stuff & Placing) | null {
  const top = standing(room, path);
  return top && MixinApi.isPlacing(top) ? top : null;
}

/** What is in the kitchen to work with: what stands there, and what is in an open bag of it. */
function within(room: Room): Stuff[] {
  return room
    .getContents()
    .filter((t) => !t.isAgent())
    .flatMap((t) => [t, ...(MixinApi.isContainer(t) ? t.getContents() : [])]);
}

/** Is this some of `tag`: made of it, or holding it (a sack of flour, a crock of dough)? */
function holds(thing: Stuff, tag: string): boolean {
  if (MixinApi.isTangible(thing) && thing.getMaterial()?.hasTag(tag)) return true;
  if (!MixinApi.isBulkable(thing) || !thing.hasInteriorBulk() || thing.isBulkEmpty('interior')) return false;
  return thing.getBulkMaterial('interior')?.hasTag(tag) === true;
}

/**
 * A vessel of `word`: a trough of dough, by what is in it (proofed or gone flat,
 * it is dough), or a bowl of sauce, by the recipe that made it.
 */
function isBatchOf(thing: Stuff, word: string): thing is Stuff & Containable & Bulkable {
  return (
    MixinApi.isBulkable(thing) &&
    MixinApi.isContainable(thing) &&
    thing.hasInteriorBulk() &&
    !thing.isBulkEmpty('interior') &&
    (thing.getBulkMaterial('interior')?.hasTag(word) === true || thing.getBulkPayload('interior')?.recipeId === word)
  );
}

function litersOf(room: Room, word: string): number {
  return within(room).reduce((sum, t) => sum + (isBatchOf(t, word) ? t.getBulkAmount('interior').rawValue() : 0), 0);
}

/** How much of `tag` this is, kg, or holds. */
function kgOf(thing: Stuff, tag: string): number {
  if (!holds(thing, tag) || !MixinApi.isTangible(thing)) return 0;
  // A stack's mass is one piece's.
  if (thing.getMaterial()?.hasTag(tag)) return thing.getMass().rawValue() * (MixinApi.isStackable(thing) ? thing.getQuantity() : 1);
  if (!MixinApi.isBulkable(thing)) return 0;
  return (thing.getBulkAmount('interior').rawValue() / 1000) * (thing.getBulkMaterial('interior')?.getDensity().rawValue() ?? 0);
}

/** A bag or a bottle with nothing left in it. */
function isUsedUp(thing: Stuff): boolean {
  if (MixinApi.isBulkable(thing) && thing.hasInteriorBulk()) return thing.isBulkEmpty('interior');
  return MixinApi.isContainer(thing) && thing.getContents().length === 0;
}

/** Some of `tag` in it that has turned (`off`), or that has not. */
function holdsWithin(thing: Stuff, tag: string, off: boolean): boolean {
  return [thing, ...(MixinApi.isContainer(thing) ? thing.getContents() : [])].some((t) => holds(t, tag) && hasTurned(t) === off);
}

/** Gone off, however little. */
function hasTurned(thing: Stuff): boolean {
  return MixinApi.isFresh(thing) && thing.getFreshnessBand() !== 'fresh';
}

function dishesOf(ctx: BrainContext): Dish[] {
  return (Array.isArray(ctx.config.dishes) ? (ctx.config.dishes as unknown[]) : []).flatMap((d) => {
    const { recipe, by } = record(d);
    return typeof recipe === 'string' && typeof by === 'string' ? [{ recipe, by }] : [];
  });
}

function preparesOf(ctx: BrainContext): Preparation[] {
  return (Array.isArray(ctx.config.prepares) ? (ctx.config.prepares as unknown[]) : []).flatMap((d) => {
    const { want, by, liters } = record(d);
    return typeof want === 'string' && typeof by === 'string' ? [{ want, by, liters: positive(liters) }] : [];
  });
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function strings(value: unknown): string[] {
  return (Array.isArray(value) ? (value as unknown[]) : [value]).filter((v): v is string => typeof v === 'string' && v !== '');
}

function positive(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

function lineOf(ctx: BrainContext, key: string): string {
  const line = record(ctx.config.lines)[key];
  return typeof line === 'string' ? line : '';
}

function nowS(): number {
  return WorldClockApi.getNow().rawValue();
}
