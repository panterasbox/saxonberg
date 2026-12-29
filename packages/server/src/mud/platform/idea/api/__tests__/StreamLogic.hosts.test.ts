/**
 * ⭐ Who is on the air — tracked by the streams themselves (sweep-2 W7, K4), and
 * asked of nobody else: each phase and program change is the stream's own
 * report, checked here against a recount of the world.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TrackedApi } from '../../../../api/tracked';
import { PlayerApi } from '../../../../api/player';
import { StreamApi } from '../../../../api/stream';
import { StuffApi } from '../../../../api/stuff';
import { AppApi } from '../../../../api/app';
import { EventApi } from '../../../../api/event';
import { ContainmentApi } from '../../../../api/containment';
import { recountTracked } from '../../../../api/__tests__/tracked-recount';
import { ExecutionContextApi } from '../../../../api/execution-context';
import Avatar from '../../../agent/PrimaryAvatar';
import RodneyApp from '../../RodneyApp';
import Interactive from '../../Interactive';
import Location from '../../../place/Location';
import { StandbyReason } from '../../../../lib/livestream/StandbyReason';
import { StreamLogic } from '../StreamLogic';
import { asModule, makeStuff, withRootContext } from '../../../../lib/security/__tests__/test-setup';

const PROGRAM = '/platform/programs/cafe-hour';
let room: Location;

async function streamer(id: string): Promise<{ person: Avatar; rodney: RodneyApp; line: Interactive }> {
  const person = makeStuff(() => new Avatar());
  person.setPlayerId(id);
  vi.spyOn(person, 'save').mockResolvedValue(undefined);
  PlayerApi.registerAvatar(person);
  ContainmentApi.move(person, room);
  const rodney = await StuffApi.create(() => new RodneyApp());
  person.hostApp(rodney);
  const line = makeStuff(() => new Interactive(`sock-${id}`, `sess-${id}`, { _id: id } as never));
  line.transferTo(person);
  return { person, rodney, line };
}

// ⚠ Ids, never the live objects: a failing assertion over a connected body
// serializes the whole world to print its diff — minutes and gigabytes.
const tracked = (key: string): string[] =>
  withRootContext(StreamLogic, 'test', () => [...TrackedApi.members(StreamLogic.HOSTS, key)].map((a) => a.stuffId));
const hosts = (): string[] =>
  asModule('/platform/idea/api/CourtLogic#CourtLogic', () => StreamApi.hostsOnline().map((a) => a.stuffId));
async function recount(): Promise<void> {
  const a = await recountTracked(StreamLogic, StreamLogic.HOSTS);
  expect({ missing: a.missing, extra: a.extra }).toEqual({ missing: [], extra: 0 });
}

beforeEach(async () => {
  StuffApi.clearAll();
  ExecutionContextApi._clearForTesting();
  vi.spyOn(EventApi, 'emit').mockImplementation(() => {});
  vi.spyOn(AppApi, 'setting').mockReturnValue('' as never);
  vi.spyOn(StreamApi, 'programs').mockReturnValue({ ensure: async () => ({}), resident: () => null, get: () => null } as never);
  room = makeStuff(() => new Location());
  await recount(); // warm: what follows is tracked, not found
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('who is on the air', () => {
  it('⭐ follows each phase, and only where the person stands', async () => {
    const { rodney, person } = await streamer('p-host');
    expect(tracked('')).toEqual([rodney.stuffId]);
    expect(tracked('up')).toEqual([]);
    rodney.startStream(null);
    expect(tracked('up')).toEqual([rodney.stuffId]);
    expect(tracked('air')).toEqual([rodney.stuffId]);
    await recount();
    rodney.goLive();
    expect(StreamApi.isAnyoneOnAirAt(room.stuffId)).toBe(true);
    // …asked by a `look` from inside somebody's circle, too.
    const inside = ExecutionContextApi.runRoot(null, 'look', () => StreamApi.isAnyoneOnAirAt(room.stuffId), {
      acting: { boundary: 'test' },
      circleScope: '/home/elsewhere',
    });
    expect(inside).toBe(true);
    const yard = makeStuff(() => new Location());
    expect(StreamApi.isAnyoneOnAirAt(yard.stuffId)).toBe(false);
    ContainmentApi.move(person, yard);
    expect(StreamApi.isAnyoneOnAirAt(yard.stuffId)).toBe(true);
    expect(StreamApi.isAnyoneOnAirAt(room.stuffId)).toBe(false);
    rodney.goStandby(StandbyReason.fromData('coffee', { label: 'Coffee', copy: 'Back soon.' }), null);
    expect(tracked('air'), 'away: up, not on the air').toEqual([]);
    expect(tracked('up')).toEqual([rodney.stuffId]);
    await recount();
    rodney.goOffline();
    expect(tracked('up')).toEqual([]);
    expect(StreamApi.isAnyoneOnAirAt(yard.stuffId)).toBe(false);
    await recount();
  });

  it('⭐ a program run and cleared; and one restored past every setter', async () => {
    const { rodney } = await streamer('p-host');
    await rodney.setStreamProgram(PROGRAM);
    expect(tracked('program')).toEqual([rodney.stuffId]);
    await rodney.setStreamProgram(null);
    expect(tracked('program')).toEqual([]);
    rodney.streamPhase = 'live';
    rodney.streamProgram = PROGRAM;
    rodney.onRestored();
    expect(tracked('air')).toEqual([rodney.stuffId]);
    expect(tracked('program')).toEqual([rodney.stuffId]);
    await recount();
  });

  it('⭐ a host whose line dropped is nobody\'s to tell; back, they are; gone, the stream is too', async () => {
    const { rodney, person, line } = await streamer('p-host');
    rodney.startStream(null);
    expect(hosts()).toEqual([rodney.stuffId]);
    line.detach();
    expect(hosts()).toEqual([]);
    expect(StreamApi.isAnyoneOnAirAt(room.stuffId)).toBe(false);
    line.transferTo(person);
    expect(hosts()).toEqual([rodney.stuffId]);
    StuffApi.destruct(person);
    expect(hosts()).toEqual([]);
    expect(tracked('')).toEqual([]);
    await recount();
  });
});
