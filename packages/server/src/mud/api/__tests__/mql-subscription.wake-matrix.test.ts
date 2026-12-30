/**
 * ⭐⭐ The wake matrix (crowded-rooms W2, D1/D2): a dependency is the Stuff
 * that was read, with the fields that were read.
 *
 * For every field a card can show (`REF_FIELDS` ∪ `DETAIL_FIELDS`) a
 * scripted mutation on a thing:
 *   (a) wakes a subject-bound subscription on the thing;
 *   (b) wakes one on its PLACE exactly when the place's projection shows
 *       that field of it (its `contents` rows are `REF_FIELDS`);
 *   (c) wakes nothing bound to another thing in the same place;
 *   (d) wakes nothing in another place.
 * A field with no mutation here is listed by name as a residual, so a new
 * field without a row fails. Plus: a desk ↔ floor move wakes the room's
 * card and the desk's both ways; a newcomer wakes a `here:i` subscription
 * that declared no flag; a viewer who learns a name re-projects THEIR row
 * and nobody else's.
 *
 * A wake is counted as a re-resolve (`collectProjections` — one per
 * resolve-and-project).
 */
import '../../../test-bootstrap';
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SubscriptionApi, REF_FIELDS, DETAIL_FIELDS } from '../subscription';
import { MqlApi } from '../mql';
import { EventApi } from '../event';
import { StuffApi } from '../stuff';
import { ShadowApi } from '../shadow';
import { ContainmentApi } from '../containment';
import { Stuff } from '../../lib/stuff/Stuff';
import { Shadow } from '../../lib/stuff/Shadow';
import EventRegistry from '../../platform/idea/registry/EventRegistry';
import Interactive from '../../platform/idea/Interactive';
import Avatar from '../../platform/agent/PrimaryAvatar';
import Good from '../../lib/stuff/Good';
import Place from '../../lib/stuff/Place';
import { ContainerMixin } from '../../lib/spatial/Container';
import { PlacingMixin } from '../../lib/spatial/Placing';
import { Placements } from '../../lib/spatial/Placement';
import { NamedMixin } from '../../lib/description/Named';
import { asModule } from '../../lib/security/__tests__/test-setup';

/** Open an MQL subscription on the protocol (the old `handleSubscribe` shape). */
function openMql(
  req: { interactive: Interactive; subscriptionId: string; silent?: boolean } & Record<string, unknown>,
): void {
  const { interactive, subscriptionId, silent, ...params } = req;
  void interactive.subscribe(subscriptionId, SUBSCRIPTION_SOURCES.mql, params, { silent: silent === true });
}


class Thing extends NamedMixin(Good) {
  static _mixinName = 'WakeMatrixThing';
}
class Box extends ContainerMixin(NamedMixin(Good)) {
  static _mixinName = 'WakeMatrixBox';
}
class Desk extends PlacingMixin(NamedMixin(Good)) {
  static _mixinName = 'WakeMatrixDesk';
}

class Mask extends Shadow {
  getName(): string {
    return 'a plain cup';
  }
}

async function bootRegistry(): Promise<void> {
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    Stuff._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
}

async function good<T extends Good & { setName(n: string): void }>(make: () => T, name: string, into: Stuff): Promise<T> {
  const g = await StuffApi.create(make);
  g.setName(name);
  g.setShortDescription(`a ${name}`);
  g.setKeywords([name]);
  ContainmentApi.move(g, into as never);
  return g;
}

async function viewerIn(place: Place, name: string, sock: string): Promise<{ avatar: Avatar; interactive: Interactive }> {
  const avatar = await StuffApi.create(() => new Avatar());
  avatar.setName(name);
  ContainmentApi.move(avatar, place);
  const interactive = await StuffApi.create(
    () => new Interactive(sock, `sess-${sock}`, { _id: `u-${sock}` } as never),
  );
  interactive.transferTo(avatar);
  vi.spyOn(avatar, 'onEnvelope').mockImplementation(() => undefined);
  return { avatar, interactive };
}

/** Subscribe, then count re-resolves across `mutate` (and its drain). */
async function wakes(
  interactive: Interactive,
  req: { subjectId?: string; query?: string; cardinality?: 'one' | 'many'; fields: readonly string[] },
  mutate: () => void | Promise<void>,
): Promise<number> {
  const id = `s${Math.random().toString(36).slice(2)}`;
  openMql({
    interactive,
    subscriptionId: id,
    query: req.query ?? '',
    cardinality: req.cardinality ?? 'one',
    fields: [...req.fields],
    ...(req.subjectId !== undefined ? { subjectId: req.subjectId } : {}),
    silent: true,
  });
  await SubscriptionApi._drainScheduledForTesting();
  const spy = vi.spyOn(SubscriptionApi, 'collectProjections');
  await mutate();
  await SubscriptionApi._drainScheduledForTesting();
  const n = spy.mock.calls.length;
  spy.mockRestore();
  interactive.cancelSubscription(id);
  return n;
}

/** The scripted mutation for each field the matrix drives. */
const MUTATIONS: Record<string, (t: Box, w: { place: Place; desk: Desk }) => void | Promise<void>> = {
  displayName: (t) => t.setName('renamed'),
  primaryKeyword: (t) => {
    t.setKeywords(['box', 'crate']);
    t.setPrimaryKeyword('crate');
  },
  shortDescription: (t) => t.setShortDescription('a battered box'),
  longDescription: (t) => t.setLongDescription('It has seen better days.'),
  illustrationShape: (t) => t.setIllustrationShape('square'),
  placement: (t, w) => ContainmentApi.move(t, w.desk, Placements.ON),
  contents: async (t) => {
    const pebble = await StuffApi.create(() => new Thing());
    pebble.setName('pebble');
    ContainmentApi.move(pebble, t);
  },
};

/** Fields with no mutation scripted here, and why (a new field must be added to one list). */
const RESIDUAL: Record<string, string> = {
  illustration: 'hung by an `illustration` document, not a field on the row (images W1); the approve act wakes it (W2)',
  quantity: 'Stackable; its fire (`setQuantity` → quantity) is covered by the stack suites',
  holds: 'static — never changes on a thing',
  details: 'Detailed; authored, no runtime mutation site fires it',
  bulkMaterial: 'Bulkable; its fires are bulkAmount/bulkMaterial on the vessel',
  mass: 'Tangible; no fire site (census: no mutation site)',
  worn: 'Attired; fires `occupants` on the wearer — a creature fixture',
  exits: 'Exitable; no fire site (census: no mutation site)',
  placed: 'the host’s own field — covered by the desk case below',
  present: 'a PLACE’s field (who is here) — covered by "a live place card says who is here" below',
  path: 'static — a thing\u2019s template path never changes for its life (tooltips D6)',
  rung: 'Organism (species D18) — a creature fixture, read per viewer; no fire site (census: none — a new name told or a kind learned shows on the card\u2019s next resolve)',
};

/** The fields a REF row of the thing depends on — what a place card shows of it. */
/**
 * ⭐ How long a thirty-card drain may go WITHOUT PROGRESS (#351): measured
 * against the run's own baseline — the setup that built the thirty viewers,
 * the same kind of work under the same load — and never under the 10 s the
 * quiet box was given. The drain is time-sliced in real time
 * (`DRAIN_SLICE_MS`), so fake timers would test a different drain.
 */
function drainBudget(setupMs: number): number {
  return Math.min(50_000, Math.max(10_000, 4 * setupMs));
}

/**
 * Wait for `read()` to reach `want`, failing only when it has stopped
 * MOVING for `idleMs` — a loaded box that slows the drain keeps it moving,
 * so the wait stretches with the load; a drain that stalls short is caught.
 * (A fixed deadline failed at 22 of 30 under a full test run, #351.)
 */
async function settlesAt(read: () => number, want: number, idleMs: number): Promise<void> {
  let last = read();
  let movedAt = Date.now();
  while (read() !== want && Date.now() - movedAt < idleMs) {
    await new Promise((r) => setTimeout(r, 50));
    const now = read();
    if (now !== last) {
      last = now;
      movedAt = Date.now();
    }
  }
  expect(read()).toBe(want);
}

const REF_SHOWN = new Set(['displayName', 'primaryKeyword', 'shortDescription', 'placement']);

describe('⭐⭐ the wake matrix (crowded-rooms D1/D2)', () => {
  beforeEach(async () => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    EventApi._clearAllForTesting();
    SubscriptionApi._clearAllForTesting();
    await bootRegistry();
  });

  it('every field a card shows has a scripted mutation or a named residual', () => {
    const all = new Set([...REF_FIELDS, ...DETAIL_FIELDS]);
    for (const f of all) {
      expect(f in MUTATIONS || f in RESIDUAL, `field '${f}' has no wake-matrix row`).toBe(true);
    }
  });

  for (const field of Object.keys(MUTATIONS)) {
    it(`${field}: wakes the thing’s card and (when shown) its place’s; nothing unrelated`, async () => {
      const place = await StuffApi.create(() => new Place());
      const elsewhere = await StuffApi.create(() => new Place());
      const { interactive } = await viewerIn(place, 'Alice', `a-${field}`);
      const desk = await good(() => new Desk(), 'desk', place);
      const mk = async (name: string, into: Stuff): Promise<Box> => good(() => new Box(), name, into);
      const w = { place, desk };

      const t1 = await mk('box', place);
      expect(
        await wakes(interactive, { subjectId: t1.stuffId, fields: DETAIL_FIELDS }, () => MUTATIONS[field]!(t1, w)),
        '(a) the thing’s own card',
      ).toBeGreaterThan(0);

      const t2 = await mk('box', place);
      const placeWakes = await wakes(
        interactive,
        { subjectId: place.stuffId, fields: DETAIL_FIELDS },
        () => MUTATIONS[field]!(t2, w),
      );
      if (REF_SHOWN.has(field)) expect(placeWakes, '(b) the place card shows it').toBeGreaterThan(0);
      else expect(placeWakes, '(b) the place card does not show it').toBe(0);

      const t3 = await mk('box', place);
      const other = await mk('barrel', place);
      expect(
        await wakes(interactive, { subjectId: other.stuffId, fields: DETAIL_FIELDS }, () => MUTATIONS[field]!(t3, w)),
        '(c) another thing in the same place',
      ).toBe(0);

      const t4 = await mk('box', place);
      const far = await mk('crate', elsewhere);
      expect(
        await wakes(interactive, { subjectId: far.stuffId, fields: DETAIL_FIELDS }, () => MUTATIONS[field]!(t4, w)),
        '(d) a thing in another place',
      ).toBe(0);
    });
  }

  it('a cup moved from the desk to the floor and back wakes the room’s card and the desk’s, both ways', async () => {
    const place = await StuffApi.create(() => new Place());
    const { interactive } = await viewerIn(place, 'Alice', 'desk');
    const desk = await good(() => new Desk(), 'desk', place);
    const cup = await good(() => new Thing(), 'cup', place);
    ContainmentApi.move(cup, desk, Placements.ON);
    const room = { subjectId: place.stuffId, fields: DETAIL_FIELDS };
    const onDesk = { subjectId: desk.stuffId, fields: DETAIL_FIELDS };
    expect(await wakes(interactive, room, () => ContainmentApi.move(cup, place)), 'room: desk → floor').toBeGreaterThan(0);
    expect(await wakes(interactive, onDesk, () => ContainmentApi.move(cup, desk, Placements.ON)), 'desk: floor → desk').toBeGreaterThan(0);
    expect(await wakes(interactive, onDesk, () => ContainmentApi.move(cup, place)), 'desk: desk → floor').toBeGreaterThan(0);
    expect(await wakes(interactive, room, () => ContainmentApi.move(cup, desk, Placements.ON)), 'room: floor → desk').toBeGreaterThan(0);
  });

  it('a newcomer wakes a `here:i` subscription that declared no flag; one in another place does not', async () => {
    const place = await StuffApi.create(() => new Place());
    const elsewhere = await StuffApi.create(() => new Place());
    const { interactive } = await viewerIn(place, 'Alice', 'here');
    const q = { query: 'here:i', cardinality: 'many' as const, fields: REF_FIELDS };
    expect(await wakes(interactive, q, () => good(() => new Thing(), 'stranger', place).then(() => undefined))).toBeGreaterThan(0);
    expect(await wakes(interactive, q, () => good(() => new Thing(), 'faraway', elsewhere).then(() => undefined))).toBe(0);
  });

  it('a viewer who learns who someone is re-projects THEIR row of them, and nobody else’s', async () => {
    const place = await StuffApi.create(() => new Place());
    const a = await viewerIn(place, 'Alice', 'belief-a');
    const b = await viewerIn(place, 'Bob', 'belief-b');
    const x = await viewerIn(place, 'Xan', 'belief-x');
    // A person is believed by their identity path (filed at register).
    StuffApi.unregister(x.avatar);
    Stuff._stampTemplatePath(x.avatar, '/platform/agent/Avatar/xan');
    StuffApi.register(x.avatar);
    const row = { subjectId: x.avatar.stuffId, fields: REF_FIELDS };
    const learn = (): void => asModule('/platform/idea/api/RecognitionLogic#RecognitionLogic', () => a.avatar.learnIdentityOf(x.avatar, 'Xan'));
    expect(await wakes(a.interactive, row, learn), 'the learner’s row').toBeGreaterThan(0);
    expect(await wakes(b.interactive, row, learn), 'another viewer’s row').toBe(0);
  });

  it('⭐ one body walking into a room of thirty wakes the thirty room cards and none of thirty bound to a barrel there', async () => {
    const setupStarted = Date.now();
    const place = await StuffApi.create(() => new Place());
    const barrel = await good(() => new Thing(), 'barrel', place);
    const viewers: Interactive[] = [];
    for (let i = 0; i < 30; i++) viewers.push((await viewerIn(place, `P${i}`, `crowd-${i}`)).interactive);
    const budget = drainBudget(Date.now() - setupStarted);
    for (const [i, interactive] of viewers.entries()) {
      for (const [id, subjectId] of [[`room-${i}`, place.stuffId], [`barrel-${i}`, barrel.stuffId]] as const) {
        openMql({
          interactive, subscriptionId: id, query: '', cardinality: 'one',
          fields: [...DETAIL_FIELDS], subjectId, silent: true,
        });
      }
    }
    await SubscriptionApi._drainScheduledForTesting();
    const spy = vi.spyOn(SubscriptionApi, 'collectProjections');
    await good(() => new Thing(), 'newcomer', place);
    // The drain is time-sliced (it gives the loop back every 20 ms), so
    // wait for it to settle, then make sure nothing more arrives.
    await settlesAt(() => spy.mock.calls.length, 30, budget);
    await new Promise((r) => setTimeout(r, 300));
    expect(spy.mock.calls.length, 'exactly the thirty room cards').toBe(30);
    spy.mockRestore();
  }, 180_000); // the progress wait is the bound (settlesAt); this is only a backstop

  /**
   * ⭐⭐ Row-level dirt (crowded-rooms D3): a re-resolve re-projects only the
   * rows whose reads fired. A child row is computed through
   * `projectFields`, which describes it for the viewer — so `describeFor`
   * counts the child rows computed (the room's own row reads a viewer-blind
   * name).
   */
  describe('⭐⭐ a re-resolve re-projects only what changed (D3)', () => {
    async function roomOfThirty(): Promise<{ place: Place; interactive: Interactive; things: Thing[] }> {
      const place = await StuffApi.create(() => new Place());
      const { interactive } = await viewerIn(place, 'Alice', `memo-${Math.random()}`);
      const things: Thing[] = [];
      for (let i = 0; i < 30; i++) things.push(await good(() => new Thing(), `thing${i}`, place));
      openMql({
        interactive, subscriptionId: 'room', query: '', cardinality: 'one',
        fields: [...DETAIL_FIELDS], subjectId: place.stuffId, silent: true,
      });
      await SubscriptionApi._drainScheduledForTesting();
      return { place, interactive, things };
    }
    async function rowsComputedBy(mutate: () => unknown): Promise<number> {
      const spy = vi.spyOn(Stuff.prototype, 'describeFor');
      await mutate();
      await SubscriptionApi._drainScheduledForTesting();
      const n = spy.mock.calls.length;
      spy.mockRestore();
      return n;
    }

    it('one arrival costs one child row (the newcomer), not thirty-one', async () => {
      const { place } = await roomOfThirty();
      expect(await rowsComputedBy(() => good(() => new Thing(), 'newcomer', place))).toBe(1);
    });

    it('a rename re-projects one row', async () => {
      const { things } = await roomOfThirty();
      expect(await rowsComputedBy(() => things[7]!.setName('renamed'))).toBe(1);
    });

    it('⭐ W8 — one arrival into a room of thirty, watched by thirty room cards, resolves the room’s membership ONCE', async () => {
      const setupStarted = Date.now();
      const place = await StuffApi.create(() => new Place());
      for (let i = 0; i < 30; i++) await good(() => new Thing(), `thing${i}`, place);
      const viewers: Interactive[] = [];
      for (let i = 0; i < 30; i++) viewers.push((await viewerIn(place, `V${i}`, `w8-${i}`)).interactive);
      const budget = drainBudget(Date.now() - setupStarted);
      for (const [i, interactive] of viewers.entries()) {
        openMql({
          interactive, subscriptionId: `room-${i}`, query: '', cardinality: 'one',
          fields: [...DETAIL_FIELDS], subjectId: place.stuffId, silent: true,
        });
      }
      await SubscriptionApi._drainScheduledForTesting();
      const projections = vi.spyOn(SubscriptionApi, 'collectProjections');
      const resolves = vi.spyOn(MqlApi, 'resolveMany');
      await good(() => new Thing(), 'newcomer', place);
      await settlesAt(() => projections.mock.calls.length, 30, budget);
      expect(resolves.mock.calls.length, 'the membership, once for all thirty cards').toBe(1);
      projections.mockRestore();
      resolves.mockRestore();
    }, 180_000); // the progress wait is the bound (settlesAt); this is only a backstop

    it('a row that left is dropped, and nothing else is recomputed', async () => {
      const { things } = await roomOfThirty();
      const elsewhere = await StuffApi.create(() => new Place());
      expect(await rowsComputedBy(() => ContainmentApi.move(things[3]!, elsewhere))).toBe(0);
    });
  });

  /** ⭐⭐ A card you cannot see (crowded-rooms D4/D5): paused, it costs nothing. */
  describe('⭐⭐ pause and resume (D4/D5)', () => {
    it('a paused subscription has no index entries, is never re-resolved and emits nothing across fifty mutations', async () => {
      const place = await StuffApi.create(() => new Place());
      const { avatar, interactive } = await viewerIn(place, 'Alice', 'pause');
      void avatar;
      // ⭐ The protocol sends through the SESSION (one wire), never the body.
      const sent: Array<{ type: string }> = [];
      vi.spyOn(interactive, 'sendEnvelope').mockImplementation((t: unknown) => {
        sent.push(t as { type: string });
      });
      const box = await good(() => new Box(), 'box', place);
      openMql({
        interactive, subscriptionId: 'card', query: '', cardinality: 'one',
        fields: [...DETAIL_FIELDS], subjectId: box.stuffId, silent: true,
      });
      interactive.pauseSubscription('card');
      expect(SubscriptionApi._getDependencyIndexEntryCountForTesting(), 'no entries').toBe(0);
      const spy = vi.spyOn(SubscriptionApi, 'collectProjections');
      for (let i = 0; i < 50; i++) box.setName(`box${i}`);
      await SubscriptionApi._drainScheduledForTesting();
      expect(spy, 'never re-resolved').not.toHaveBeenCalled();
      expect(sent.filter((e) => e.type.startsWith('subscription'))).toEqual([]);

      interactive.resumeSubscription('card');
      const results = sent.filter((e) => e.type === 'subscription-result') as unknown as Array<{
        subscriptionId: string;
        rev: number;
        snapshot: Array<{ displayName?: string }>;
      }>;
      expect(results, 'exactly one result on resume').toHaveLength(1);
      expect(results[0]!.subscriptionId).toBe('card');
      expect(results[0]!.rev, 'a reset').toBe(0);
      expect(results[0]!.snapshot[0]?.displayName).toBe('box49');
      expect(SubscriptionApi._getDependencyIndexEntryCountForTesting(), 'entries back').toBeGreaterThan(0);
      // …and it wakes again.
      expect(await wakes(interactive, { subjectId: box.stuffId, fields: DETAIL_FIELDS }, () => box.setName('again'))).toBeGreaterThan(0);
      spy.mockRestore();
    });

    it('a cancel forgets the pause; an unknown id is a skip', async () => {
      const place = await StuffApi.create(() => new Place());
      const { interactive } = await viewerIn(place, 'Alice', 'pause2');
      const box = await good(() => new Box(), 'box', place);
      const sub = { interactive, subscriptionId: 'c', query: '', cardinality: 'one' as const, fields: [...DETAIL_FIELDS], subjectId: box.stuffId, silent: true as const };
      openMql(sub);
      interactive.pauseSubscription('c');
      expect(interactive.isSubscriptionPaused('c')).toBe(true);
      interactive.cancelSubscription('c');
      openMql(sub);
      expect(interactive.isSubscriptionPaused('c'), 'a reopened id starts shown').toBe(false);
      expect(() => interactive.pauseSubscription('nope')).not.toThrow();
      expect(() => interactive.resumeSubscription('nope')).not.toThrow();
    });
  });
});


/**
 * ⭐⭐ The event bus tells the registry only about the objects its cards read
 * (sweep-2 review): a change to anything else stops at the bus. What a card
 * shows may not depend on having been told.
 */
describe('⭐⭐ a card is told only about what it read (sweep-2 review)', () => {
  beforeEach(async () => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    EventApi._clearAllForTesting();
    SubscriptionApi._clearAllForTesting();
    await bootRegistry();
  });

  /** Open `subjectId`'s card; the snapshot, and what is sent after it. */
  function card(interactive: Interactive, id: string, subjectId: string) {
    const deltas: Array<{ subscriptionId: string; changes: Array<{ fields?: Record<string, unknown> }> }> = [];
    vi.spyOn(interactive, 'sendEnvelope').mockImplementation((t: unknown) => {
      const e = t as { type: string };
      if (e.type === 'subscription-delta') deltas.push(e as never);
    });
    const rows = interactive.subscribe(id, SUBSCRIPTION_SOURCES.mql, {
      query: '', cardinality: 'one', fields: [...DETAIL_FIELDS], subjectId,
    }, { silent: true }) as unknown as Array<{ contents?: Array<{ displayName: string }> }>;
    return { names: (rows[0]?.contents ?? []).map((r) => r.displayName), deltas };
  }

  it('⭐ a shared read is not reused over a change to something nobody was watching', async () => {
    const place = await StuffApi.create(() => new Place());
    const { interactive } = await viewerIn(place, 'Alice', 'shared');
    const box = await good(() => new Box(), 'box', place);
    const barrel = await good(() => new Thing(), 'barrel', place);
    card(interactive, 'other', barrel.stuffId); // somebody is listening throughout
    expect(card(interactive, 'one', box.stuffId).names).toEqual([]);
    interactive.cancelSubscription('one'); // the box is nobody's now
    const sent = EventApi.history('stuff.fieldChanged').length;
    ContainmentApi.move(await good(() => new Thing(), 'pebble', await StuffApi.create(() => new Place())), box);
    await SubscriptionApi._drainScheduledForTesting();
    expect(EventApi.history('stuff.fieldChanged').length, 'nobody was told').toBe(sent);
    expect(card(interactive, 'two', box.stuffId).names).toEqual(['pebble']);
  });

  it('⭐ nor over a change made while no card was open at all', async () => {
    const place = await StuffApi.create(() => new Place());
    const { interactive } = await viewerIn(place, 'Alice', 'none');
    const box = await good(() => new Box(), 'box', place);
    expect(card(interactive, 'one', box.stuffId).names).toEqual([]);
    interactive.cancelSubscription('one');
    ContainmentApi.move(await good(() => new Thing(), 'pebble', await StuffApi.create(() => new Place())), box);
    await SubscriptionApi._drainScheduledForTesting();
    expect(card(interactive, 'two', box.stuffId).names).toEqual(['pebble']);
  });

  it('⭐ a room changed by somebody else is shown by the card open on it', async () => {
    const place = await StuffApi.create(() => new Place());
    const { interactive } = await viewerIn(place, 'Alice', 'room');
    const cup = await good(() => new Thing(), 'cup', await StuffApi.create(() => new Place()));
    const { names, deltas } = card(interactive, 'room', place.stuffId);
    expect(names).toEqual([]);
    ContainmentApi.move(cup, place);
    await vi.waitFor(() => expect(JSON.stringify(deltas)).toContain('cup'), { timeout: 30_000 });
    // The newcomer's own row is watched from here on.
    deltas.length = 0;
    cup.setName('goblet');
    await vi.waitFor(() => expect(JSON.stringify(deltas)).toContain('goblet'), { timeout: 30_000 });
  });

  it('⭐ a shadow put on what a card is open on by somebody else is shown by it', async () => {
    const place = await StuffApi.create(() => new Place());
    const { interactive } = await viewerIn(place, 'Alice', 'mask');
    const cup = await good(() => new Thing(), 'cup', place);
    const { deltas } = card(interactive, 'cup', cup.stuffId);
    await StuffApi.create(() => new Mask()).then((m) => ShadowApi.attach(cup, m));
    await vi.waitFor(() => expect(JSON.stringify(deltas)).toContain('a plain cup'), { timeout: 30_000 });
  });

  it('⭐ the registry replaced (a hot reload): the cards opened on the new one are told', async () => {
    const place = await StuffApi.create(() => new Place());
    const { interactive } = await viewerIn(place, 'Alice', 'reload');
    const box = await good(() => new Box(), 'box', place);
    card(interactive, 'before', box.stuffId);
    interactive.cancelAllSubscriptions();
    const old = StuffApi.findByTemplatePath<Stuff>(SUBSCRIPTION_SOURCES.mql)!;
    StuffApi.destruct(old);
    SubscriptionApi._clearAllForTesting();
    const { deltas } = card(interactive, 'after', box.stuffId);
    expect(StuffApi.findByTemplatePath<Stuff>(SUBSCRIPTION_SOURCES.mql)).not.toBe(old);
    box.setName('crate');
    await vi.waitFor(() => expect(JSON.stringify(deltas)).toContain('crate'), { timeout: 30_000 });
  });
});

/**
 * ⭐⭐ A live place card's "Here" is LIVE (navigation-server review): the
 * look's prose froze it at the look, so an arrival reached the card as a
 * delta and never showed. `present` is the same people rule as `look`'s
 * (`Place.peopleHereFor`), projected as a field.
 */
describe('⭐⭐ a live place card says who is here (navigation-server review)', () => {
  it('someone walking in joins `present`; walking out leaves it; the look agrees on the chip', async () => {
    const place = await StuffApi.create(() => new Place());
    const elsewhere = await StuffApi.create(() => new Place());
    const { avatar, interactive } = await viewerIn(place, 'Alice', 'here');
    void avatar;
    const sent: Array<{ type: string; changes?: Array<{ fields?: { present?: Array<{ label: string }> } }> }> = [];
    vi.spyOn(interactive, 'sendEnvelope').mockImplementation((t: unknown) => {
      sent.push(t as never);
    });
    const bob = await StuffApi.create(() => new Avatar());
    bob.setName('Bob');
    ContainmentApi.move(bob, elsewhere);
    const snap = interactive.subscribe('room', SUBSCRIPTION_SOURCES.mql, {
      query: '', cardinality: 'one', fields: [...DETAIL_FIELDS], subjectId: place.stuffId,
    }, { silent: true }) as Array<{ present?: Array<{ label: string }> }>;
    expect(snap[0]?.present ?? []).toEqual([]);

    ContainmentApi.move(bob, place);
    await SubscriptionApi._drainScheduledForTesting();
    const presentNow = (): string[] => {
      const deltas = sent.filter((e) => e.type === 'subscription-delta');
      const last = deltas.at(-1)?.changes?.find((c) => c.fields?.present !== undefined);
      return (last?.fields?.present ?? []).map((p) => p.label);
    };
    expect(presentNow()).toEqual([bob.describeFor(avatar)]);
    // The same chip `look` would show for this viewer — one rule.
    expect(place.peopleHereFor(avatar)).toEqual([bob.presenceChipFor(avatar)]);

    ContainmentApi.move(bob, elsewhere);
    await SubscriptionApi._drainScheduledForTesting();
    expect(presentNow()).toEqual([]);
  });
});
