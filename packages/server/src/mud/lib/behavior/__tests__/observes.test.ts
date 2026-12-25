/**
 * `observes` — a person keeps a holiday of their people (culture-language
 * D6): on the day, on shift, the prop is set on the fixture and the steps
 * said; after the shift it is taken down with the end line. The host
 * remembers the year it kept the day, so the observance runs once.
 *
 * A staged NPC (Tolla's own wiring is her row's — W8): a room, a back bar that
 * things sit on, a hand whose shift the test sets. The culture row is the
 * store's (stubbed read); the clock is pinned; the clone hands back a thing
 * stamped with the prop's path.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { brain as observes } from '../observes';
import type { BrainContext } from '../brain';
import { Idea } from '../../stuff/Idea';
import type { Stuff } from '../../stuff/Stuff';
import { ContainerMixin } from '../../spatial/Container';
import { ContainableMixin } from '../../spatial/Containable';
import { PlacingMixin } from '../../spatial/Placing';
import { EmployedMixin } from '../../employment/Employed';
import { ContainmentApi } from '../../../api/containment';
import { CultureApi } from '../../../api/culture';
import { DocumentApi } from '../../../api/document';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { DefaultCalendar } from '../../time/DefaultCalendar';
import { Quantity } from '../../quantity';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { BrainMoves } from '../BrainMoves';
import { Urgency } from '../Urgency';
import type { StoredDocument } from '../../document/StoredDocument';

class Room extends ContainerMixin(Idea) {
  static _mixinName = 'ObservesTestRoom';
}
class BackBar extends PlacingMixin(ContainableMixin(Idea)) {
  static _mixinName = 'ObservesTestBackBar';
}
class Lamp extends ContainableMixin(Idea) {
  static _mixinName = 'ObservesTestLamp';
}
class Hand extends EmployedMixin(ContainerMixin(ContainableMixin(Idea))) {
  static _mixinName = 'ObservesTestHand';
}

const CULTURE = '/culture/ninefold-hold/cultures/ninefold-hold';
const LAMP = '/world/testbed/thing/tallow-lamp';
const BACK_BAR = '/trade/hospitality/thing/back-bar';

const CONFIG = {
  culture: CULTURE,
  holiday: 'First Cut',
  prop: LAMP,
  on: BACK_BAR,
  steps: [
    { free: 'lights a lamp and sets it on the back bar.' },
    { free: 'reads a count aloud in the hold tongue.' },
    { free: 'raises her glass and says in the hold tongue, "Gromm tarn."' },
  ],
  endLine: 'puts out the lamp and takes it down.',
};

const at = (text: string): number => DefaultCalendar.singleton().parseDate(text).rawValue();

let room: Room;
let backBar: BackBar;
let hand: Hand;
let onShift: boolean;
let now: number;
let lines: string[];
let clones: number;

function ctx(): BrainContext {
  return {
    host: hand as unknown as Stuff,
    config: CONFIG,
    state: {},
    trigger: { source: 'candidate', raw: 'candidate' },
    say: vi.fn(),
    emote: vi.fn(async () => undefined),
    ...new BrainMoves(hand as unknown as Stuff, CONFIG).members(),
    emoteFree: vi.fn((text: string) => {
      lines.push(text);
    }),
  };
}

/** One beat: asked, and run if it wants it — with the host's own scratch when given. */
async function beat(state?: Record<string, unknown>): Promise<boolean> {
  const c = state ? { ...ctx(), state } : ctx();
  if ((await observes.urgency(c)).band === 'idle') return false;
  await observes.act(c);
  return true;
}

const lampsOnTheBar = (): Stuff[] => [...backBar.getPlaced()].filter((t) => t.getTemplatePath() === LAMP);

beforeEach(() => {
  lines = [];
  clones = 0;
  onShift = true;
  now = at('1 Ingot 3 07:00');
  CultureApi.cultures().forget();
  vi.spyOn(DocumentApi, 'read').mockImplementation(async (path: string) =>
    path === CULTURE
      ? ({
          getPath: () => CULTURE,
          getKind: () => 'culture',
          getData: () => ({ name: 'Ninefold Hold', holidays: [{ name: 'First Cut', month: 'Ingot', day: 1 }] }),
        } as unknown as StoredDocument)
      : null,
  );
  vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(now, 's'));
  vi.spyOn(Hand.prototype, 'isOnShift').mockImplementation(() => onShift);
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
    clones += 1;
    return makeStuffAtPath(() => new Lamp(), path);
  }) as never);
  room = makeStuff(() => new Room());
  backBar = makeStuffAtPath(() => new BackBar(), BACK_BAR);
  hand = makeStuff(() => new Hand());
  ContainmentApi.move(backBar, room);
  ContainmentApi.move(hand, room);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('observes', () => {
  it('⭐ on the day, on shift: sets the lamp on the back bar and says the observance, in order', async () => {
    expect(await beat()).toBe(true);
    expect(lampsOnTheBar()).toHaveLength(1);
    expect(lines).toEqual([
      'lights a lamp and sets it on the back bar.',
      'reads a count aloud in the hold tongue.',
      'raises her glass and says in the hold tongue, "Gromm tarn."',
    ]);
  });

  it('⭐ the day outranks the day’s work: a keeper pressing to restock still keeps it (drive step 12)', async () => {
    const wants = await observes.urgency(ctx());
    expect(wants.outranks(new Urgency('pressing', 'reaches for the order book'), 'social', 'work')).toBe(true);
  });

  it('⭐ two beats at once keep the day once — the second asks before the first lamp has landed (drive step 12)', async () => {
    const shared: Record<string, unknown> = {};
    const a = { ...ctx(), state: shared };
    const b = { ...ctx(), state: shared };
    await Promise.all([observes.act(a), observes.act(b)]);
    expect(lampsOnTheBar()).toHaveLength(1);
    expect(lines.filter((l) => l.startsWith('lights a lamp'))).toHaveLength(1);
  });

  it('runs once per shift-day: the lamp standing is the memory', async () => {
    await beat();
    expect(await beat()).toBe(false);
    now = at('1 Ingot 3 13:00');
    expect(await beat()).toBe(false);
    expect(clones).toBe(1);
    expect(lampsOnTheBar()).toHaveLength(1);
  });

  it('⭐ after the shift: puts the lamp out and takes it down, then rests', async () => {
    await beat();
    lines = [];
    onShift = false;
    expect(await beat()).toBe(true);
    expect(lines).toEqual(['puts out the lamp and takes it down.']);
    expect(lampsOnTheBar()).toHaveLength(0);
    expect(await beat()).toBe(false);
    expect(clones).toBe(1);
  });

  it('⭐⭐ at the shift’s end, before the roster moves her off: the lamp comes down where it stands (G7, W8)', async () => {
    await beat();
    lines = [];
    // The roster tick runs `endsShift` after the record turns and before the move.
    await observes.endsShift(ctx());
    expect(lines).toEqual(['puts out the lamp and takes it down.']);
    expect(lampsOnTheBar()).toHaveLength(0);
    // Nothing standing: the shift's end says nothing.
    await observes.endsShift(ctx());
    expect(lines).toHaveLength(1);
  });

  it('the day over, still on shift: the lamp comes down too', async () => {
    await beat();
    now = at('2 Ingot 3 00:30');
    expect(await beat()).toBe(true);
    expect(lampsOnTheBar()).toHaveLength(0);
  });

  it('a restart that lost the lamp mid-shift lights it again (P32)', async () => {
    await beat();
    StuffApi.destruct(lampsOnTheBar()[0]!);
    lines = [];
    expect(await beat()).toBe(true);
    expect(lampsOnTheBar()).toHaveLength(1);
    expect(lines[0]).toBe('lights a lamp and sets it on the back bar.');
  });

  it('⛔ a lamp a guest walks off with is not set out again: the day is kept once (no lamp faucet)', async () => {
    const state: Record<string, unknown> = {};
    await beat(state);
    const guest = makeStuff(() => new Hand());
    ContainmentApi.move(guest, room);
    ContainmentApi.move(lampsOnTheBar()[0]! as never, guest);
    expect(await beat(state)).toBe(false);
    now = at('1 Ingot 3 13:00');
    expect(await beat(state)).toBe(false);
    expect(clones).toBe(1);
    // Her shift ends: the lamp the guest carries is left with the guest.
    await observes.endsShift({ ...ctx(), state });
    expect(guest.getContents()).toHaveLength(1);
  });

  it('⭐ her lamp comes down at the shift’s end even when she has stepped away — unseen, with no line', async () => {
    const state: Record<string, unknown> = {};
    await beat(state);
    lines = [];
    const yard = makeStuff(() => new Room());
    ContainmentApi.move(hand, yard);
    await observes.endsShift({ ...ctx(), state });
    expect(lampsOnTheBar()).toHaveLength(0);
    expect(lines).toEqual([]);
  });

  it('wants nothing off the day, or off shift, or away from the back bar', async () => {
    now = at('2 Ingot 3 07:00');
    expect(await beat()).toBe(false);
    now = at('1 Ingot 3 07:00');
    onShift = false;
    expect(await beat()).toBe(false);
    onShift = true;
    ContainmentApi.move(backBar, null);
    expect(await beat()).toBe(false);
    expect(clones).toBe(0);
  });

  it('a step in a language is speech in it', async () => {
    const config = { ...CONFIG, steps: [{ say: 'Gromm tarn.', language: '/platform/languages/trade' }] };
    vi.spyOn(CultureApi, 'languages').mockReturnValue({ ensure: async () => 'the-language' } as never);
    const c = { ...ctx(), config };
    await observes.act(c);
    expect(c.say).toHaveBeenCalledWith('Gromm tarn.', undefined, 'the-language');
  });
});
