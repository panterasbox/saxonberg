/**
 * ⭐ The crossing bench — what one body's own step costs in a crowded room:
 * the way's gates, the move, the floor's soil, the walk over what lies there.
 *
 * Every own-power crossing of every body runs this, NPCs included, so it has
 * to stay cheap; forty things and twenty bodies stand in each room, and none
 * of them is a hazard, which is nearly every room there is.
 *
 * A benchmark shaped like a test: it rides `pnpm test:gym`, never `pnpm test`.
 * It prints CPU microseconds per crossing (median of nine rounds). ⚠ CPU time
 * on a shared box: compare runs taken side by side, and read anything under
 * ±10 % as noise (docs/testing.md).
 */
import '../../../../test-bootstrap';
import { it, expect, vi } from 'vitest';
import { Creature } from '../../creature/Creature';
import { MobileMixin } from '../Mobile';
import Good from '../../stuff/Good';
import Location from '../../place/Location';
import Exit from '../../boundary/Exit';
import { buildAllModes } from '../../locomotion/__tests__/test-helpers';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { setFlatGaits } from '../../species/__tests__/flat-body';
import { shoes, standPeoples } from '../../slot/__tests__/sized-people';
import { BiomeApi } from '../../../api/biome';
import { ContainmentApi } from '../../../api/containment';
import { LocomotionApi } from '../../../api/locomotion';
import { MessageApi } from '../../../api/message';
import { makeStuff } from '../../security/__tests__/test-setup';

class Walker extends MobileMixin(Creature) {
  static _mixinName = 'BenchWalker';
}

const ROUNDS = 9;
const CROSSINGS = 300;

it('one step into a crowded room', async () => {
  installV1QuantityMarshallers();
  buildAllModes();
  const human = standPeoples().human;
  setFlatGaits(human.getBodyPlan()!, ['walk']);
  const b: Record<string, unknown> = {};
  for (const m of ['topic', 'meta', 'toSelf', 'toPeers']) b[m] = () => b;
  b.send = () => {};
  vi.spyOn(MessageApi, 'scene').mockReturnValue(b as never);
  vi.spyOn(BiomeApi, 'resolveAtmosphereFor').mockResolvedValue('air' as never);
  const body = (): Walker => {
    const c = makeStuff(() => new Walker());
    c.setSpecies(human);
    c.seatInSlots(shoes(), ['feet']);
    return c;
  };
  const rooms = [0, 1].map(() => {
    const room = makeStuff(() => new Location());
    for (let i = 0; i < 40; i++) ContainmentApi.move(makeStuff(() => new Good()), room);
    for (let i = 0; i < 20; i++) ContainmentApi.move(body(), room);
    return room;
  });
  const ways = [
    makeStuff(() => new Exit({ direction: 'east', source: rooms[0]!, destination: rooms[1]! })),
    makeStuff(() => new Exit({ direction: 'west', source: rooms[1]!, destination: rooms[0]! })),
  ];
  const me = body();
  ContainmentApi.move(me, rooms[0]!);
  const times: number[] = [];
  for (let r = 0; r < ROUNDS + 2; r++) {
    const t0 = process.cpuUsage();
    for (let i = 0; i < CROSSINGS; i++) {
      const went = await LocomotionApi.go(me, ways[i % 2]!, 'walk');
      expect(went.ok).toBe(true);
    }
    const spent = process.cpuUsage(t0);
    if (r >= 2) times.push((spent.user + spent.system) / CROSSINGS);
  }
  times.sort((x, y) => x - y);
  console.log(`crossing: ${times[Math.floor(ROUNDS / 2)]!.toFixed(0)} µs (${times[0]!.toFixed(0)}–${times[ROUNDS - 1]!.toFixed(0)})`);
}, 300_000);
