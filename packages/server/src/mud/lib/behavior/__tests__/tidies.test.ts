/**
 * `tidies` — the keeper's round (sanitation N14, D27): it stands down while
 * a colleague holds its seat, wants an empty holder's supply, and moves on
 * only after its dwell. The world reads (a soiled floor, a broken toilet,
 * a left scarf) are driven in a world (W9's boot, W10's drive).
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { brain as tidies } from '../tidies';
import type { BrainContext } from '../brain';
import { Idea } from '../../stuff/Idea';
import type { Stuff } from '../../stuff/Stuff';
import Location from '../../place/Location';
import { ContainerMixin } from '../../spatial/Container';
import { ContainableMixin } from '../../spatial/Containable';
import { ContainmentApi } from '../../../api/containment';
import { WorldClockApi } from '../../../api/worldclock';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import { Quantity } from '../../quantity';
import { makeStuff, stampTemplatePathForTest } from '../../security/__tests__/test-setup';

const HOLDER = '/test/tidies/paper-holder';
const HOUSE = '/test/tidies/business';

class Room extends ContainerMixin(Idea) {
  static _mixinName = 'TidiesTestRoom';
}
class Holder extends ContainerMixin(ContainableMixin(Idea)) {
  static _mixinName = 'TidiesTestHolder';
}
class Keeper extends ContainerMixin(ContainableMixin(Idea)) {
  static _mixinName = 'TidiesTestKeeper';
}

let room: Room;
let keeper: Keeper;

function now(s: number): void {
  vi.spyOn(WorldClockApi, 'getNow').mockReturnValue(Quantity.of(s, 's'));
}

function ctx(state: Record<string, unknown>): BrainContext {
  return {
    host: keeper as unknown as Stuff,
    config: {
      house: HOUSE,
      seat: 'cleaner',
      round: ['south', 'down'],
      dwell: 600,
      supplies: [{ holder: HOLDER, category: 'toilet-paper', take: 200, line: 'restocks the paper.' }],
      lines: {},
    },
    state,
    trigger: { source: 'candidate', raw: 'candidate' },
    say: vi.fn(),
    emote: vi.fn(async () => undefined),
    emoteFree: vi.fn(),
    go: vi.fn(async () => true),
    goTo: vi.fn(async () => true),
    knows: () => true,
  };
}

beforeEach(() => {
  room = makeStuff(() => new Room());
  keeper = makeStuff(() => new Keeper());
  ContainmentApi.move(keeper as never, room as never);
});
afterEach(() => vi.restoreAllMocks());

describe('tidies', () => {
  it('⭐ stands down while somebody else is on its seat, and keeps on when nobody is', () => {
    const manned = vi.fn((_key: string, _besides?: Stuff) => true);
    const house = { isSeatManned: manned } as unknown as Stuff;
    vi.spyOn(StuffApi, 'findByTemplatePath').mockReturnValue(house);
    vi.spyOn(MixinApi, 'isOrganization').mockReturnValue(true);
    expect(tidies.urgency(ctx({})).band).toBe('idle');
    // Asked about the seat, leaving itself out.
    expect(manned).toHaveBeenCalledWith('cleaner', keeper);
    manned.mockReturnValue(false);
    expect(tidies.urgency(ctx({})).band).toBe('wanted');
  });

  it('moves on only once its dwell is up, and one way at a time round the round', async () => {
    const state: Record<string, unknown> = {};
    now(1_000);
    const c = ctx(state);
    await tidies.act(c);
    expect(c.go).not.toHaveBeenCalled();
    now(1_000 + 600);
    await tidies.act(c);
    expect(c.go).toHaveBeenCalledWith('south');
    // Still standing in the same room (the mock moved nobody): the dwell
    // runs from the arrival, so the next beat takes the next way.
    await tidies.act(c);
    expect(c.go).toHaveBeenLastCalledWith('down');
  });

  it('⭐ somewhere none of its round leads out of, it leaves by the way there is', async () => {
    const kitchen = makeStuff(() => new Location());
    vi.spyOn(kitchen, 'getExits').mockReturnValue(new Map([['west', {}]]) as never);
    vi.spyOn(kitchen, 'getContents').mockReturnValue([]);
    vi.spyOn(keeper, 'getContainer').mockReturnValue(kitchen as never);
    now(1_000);
    const c = ctx({});
    await tidies.act(c);
    now(1_600);
    await tidies.act(c);
    expect(c.go).toHaveBeenCalledWith('west');
  });

  it('an empty holder it has nothing for is a supply WANTED at the store', async () => {
    const holder = makeStuff(() => new Holder());
    stampTemplatePathForTest(holder, HOLDER);
    ContainmentApi.move(holder as never, room as never);
    const state: Record<string, unknown> = {};
    now(1_000);
    await tidies.act(ctx(state));
    expect(state.wants).toEqual(['toilet-paper']);
  });
});
