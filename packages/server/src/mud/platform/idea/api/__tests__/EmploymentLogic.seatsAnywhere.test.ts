/**
 * ⭐ Two answers found from their own side (sweep-2 Q8, Q9):
 *
 *  - may this person publish anywhere? — asked of THEIR records and of the
 *    rosters that name them, never of every publisher;
 *  - who sits on a committee an organization holds, signed in? — its records,
 *    its roster and whoever could head it, never everybody online.
 *
 * Each is held against the walk it replaced.
 */

import '../../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PressApi } from '../../../../api/press';
import { CompactApi } from '../../../../api/compact';
import { EmploymentApi } from '../../../../api/employment';
import { ParcelApi } from '../../../../api/parcel';
import { PlayerApi } from '../../../../api/player';
import { StuffApi } from '../../../../api/stuff';
import { KeptApi } from '../../../../api/kept';
import { TestHarnessApi } from '../../../../api/test-harness';
import BusinessEntity from '../../Business';
import { EmploymentLogic } from '../EmploymentLogic';
import { EmployedMixin } from '../../../../lib/employment/Employed';
import { Idea } from '../../../../lib/stuff/Idea';
import { makeStuffAtPath, withRootContext } from '../../../../lib/security/__tests__/test-setup';

const PRESS = '/test/press/idea/press';
const MILL = '/test/press/idea/mill';
const AVATAR = '/platform/agent/Avatar/';

class Worker extends EmployedMixin(Idea) {
  static _mixinName = 'Worker';
  public since = 0;
  public getSlotSince(): number {
    return this.since;
  }
}

let press: BusinessEntity;
let mill: BusinessEntity;
let online: Map<string, Worker>;

function person(name: string, since = 0): Worker {
  const w = makeStuffAtPath(() => new Worker(), `${AVATAR}${name}`);
  w.since = since;
  online.set(`${AVATAR}${name}`, w);
  return w;
}

/** The person's one record at the house, as a hire or a dismissal leaves it. */
const works = (who: Worker, house: BusinessEntity, positionKey: string, status = 'employed'): void => {
  who.employments = [{ organizationPath: house.getOrganizationPath(), positionKey, status: status as never, hiredAt: 0, onShiftSince: null }];
};
const slot = (positionKey: string, assignee: string) => ({ positionKey, assignee, shift: [] });

/** The press's row edited in place: its roster changes and it reports itself, as a go-live does. */
const roster = (slots: unknown[]): void =>
  withRootContext(press, 'restore', () => {
    press.rosterSlots = slots as never;
    KeptApi.touch(press);
  });

beforeEach(() => {
  StuffApi.clearAll();
  online = new Map();
  press = makeStuffAtPath(() => new BusinessEntity(), PRESS);
  press.positions = [
    { key: 'editor', label: 'editing', wageRate: 0 },
    { key: 'runner', label: 'running', wageRate: 0 },
  ];
  press.feedPath = '/test/press/releases';
  press.publishingPositions = ['editor'];
  press.appointingAuthority = { kind: 'entity', path: `${AVATAR}head` } as never;
  mill = makeStuffAtPath(() => new BusinessEntity(), MILL);
  mill.positions = [{ key: 'editor', label: 'milling', wageRate: 0 }];
  vi.spyOn(PlayerApi, 'connectedAvatarAt').mockImplementation(((path: string) => online.get(path) ?? null) as never);
  vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue({ kind: 'organization', templatePath: PRESS } as never);
  vi.spyOn(ParcelApi, 'coveringParcelOf').mockResolvedValue({ getExtent: () => '/test/press' } as never);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

/** The shipped walk: every publisher asked. */
const walked = (who: Worker): boolean => [press, mill].some((h) => h.allowsPublishingBy(who));

describe('may somebody publish anywhere (Q8)', () => {
  it('⭐ by a record, by a roster alone, not by a seat that does not publish, and not once they have gone', async () => {
    const editor = person('editor');
    const runner = person('runner');
    const named = person('named');
    const miller = person('miller');
    const nobody = person('nobody');
    const all = [editor, runner, named, miller, nobody];
    const agrees = (): boolean[] => {
      const out = all.map((w) => PressApi.holdsAnyPublishingPosition(w));
      expect(out).toEqual(all.map(walked));
      return out;
    };
    expect(agrees()).toEqual([false, false, false, false, false]);
    works(editor, press, 'editor');
    works(runner, press, 'runner');
    works(miller, mill, 'editor');
    roster([slot('editor', `${AVATAR}named`)]);
    expect(agrees()).toEqual([true, false, true, false, false]);
    works(editor, press, 'editor', 'fired');
    roster([]);
    expect(agrees()).toEqual([false, false, false, false, false]);
    expect(PressApi.holdsAnyPublishingPosition(null)).toBe(false);
    const audit = await withRootContext(TestHarnessApi, 'audit', () => KeptApi.audit(EmploymentLogic.ORGANIZATIONS as never));
    expect({ missing: audit.missing, extra: audit.extra }).toEqual({ missing: [], extra: 0 });
  });
});

describe('the committee an organization holds (Q9)', () => {
  const names = async (): Promise<string[]> => (await CompactApi.committeeMembersOf('/test/press/x')).map((m) => m.getIdentityPath()!.slice(AVATAR.length));

  it('⭐ its staff, its roster and its head, signed in, in the order they came', async () => {
    const editor = person('editor', 30);
    person('named', 10);
    person('head', 20);
    const gone = person('gone', 5);
    person('stranger', 1);
    works(editor, press, 'editor');
    works(gone, press, 'runner');
    roster([slot('runner', `${AVATAR}named`)]);
    expect(await names()).toEqual(['gone', 'named', 'head', 'editor']);
    works(gone, press, 'editor', 'fired');
    online.delete(`${AVATAR}head`); // signed out
    expect(await names()).toEqual(['named', 'editor']);
  });

  it('⭐ headed by the committee over its own land, its staff are the committee and the asking ends', async () => {
    press.appointingAuthority = { kind: 'committee', parcel: '/test/press' } as never;
    const editor = person('editor');
    person('head');
    works(editor, press, 'editor');
    expect(await names()).toEqual(['editor']);
    press.appointingAuthority = { kind: 'committee', parcel: '/test/press/deeper' } as never;
    expect(await names()).toEqual(['editor']);
  });

  it('neither read is anybody’s', () => {
    expect(() => EmploymentApi.rosteredBy(`${AVATAR}x`)).toThrow(/denied/);
    expect(() => EmploymentApi.couldHold(null)).toThrow(/denied/);
  });
});
