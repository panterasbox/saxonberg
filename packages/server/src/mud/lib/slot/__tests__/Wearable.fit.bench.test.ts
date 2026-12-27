/**
 * ⭐ The fit bench — what it costs to measure what a body has on against that
 * body, and to read the warmth of it over every part.
 *
 * `insulationAt` runs for every covering layer of every part of every body on
 * every heat reckoning, so a fit has to stay as cheap as a few field reads. A
 * shipped biped stands in six pieces, born with a height of its own.
 *
 * A benchmark shaped like a test: it rides `pnpm test:gym`, never `pnpm test`.
 * It prints CPU microseconds per call (median of nine rounds). ⚠ CPU time on a
 * shared box: compare runs taken side by side, and read anything under ±10 %
 * as noise (docs/testing.md).
 */
import '../../../../test-bootstrap';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { it, expect } from 'vitest';
import { Creature } from '../../creature/Creature';
import BodyPlan from '../../../platform/idea/species/BodyPlan';
import { standShippedModules } from '../../species/__tests__/shipped-modules';
import { makeStuff, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { PLAN, piece, socks, standPeoples, type Piece } from './sized-people';

const BIPED = fileURLToPath(new URL('../../../../../../content/species-and-names/content/stuff/idea/species/BodyPlan/biped.yaml', import.meta.url));
const ROUNDS = 9;

/** Median CPU microseconds of one call of `act`. */
function cost(calls: number, act: () => void): string {
  const times: number[] = [];
  for (let r = 0; r < ROUNDS + 2; r++) {
    const t0 = process.cpuUsage();
    for (let i = 0; i < calls; i++) act();
    const spent = process.cpuUsage(t0);
    if (r >= 2) times.push((spent.user + spent.system) / calls);
  }
  times.sort((x, y) => x - y);
  return `${times[Math.floor(ROUNDS / 2)]!.toFixed(1)} µs (${times[0]!.toFixed(1)}–${times[ROUNDS - 1]!.toFixed(1)})`;
}

it('a dressed body: one fit, and the warmth over every part', () => {
  installV1QuantityMarshallers();
  standShippedModules();
  const human = standPeoples().human;
  const row = YAML.parse(readFileSync(BIPED, 'utf8')) as { data: { slots: never[]; modules: never[] } };
  const plan = human.getBodyPlan()! as BodyPlan;
  plan.setSlots([]);
  plan.applyModules(row.data.modules);
  plan.setSlots(row.data.slots);
  const c = makeStuff(() => new Creature());
  c.setSpecies(human);
  c.setBornLine('bench#1');
  stampTemplatePathForTest(c, '/test/agent/bench');
  const worn: [string, Piece, string[]][] = [
    ['shirt', piece(['torso', 'arms']), ['torso', 'arms']],
    ['breeches', piece(['legs']), ['legs']],
    ['socks', socks(), ['feet']],
    ['shoes', piece(['feet'], { massKg: 0.9 }), ['feet']],
    ['coat', piece(['torso', 'arms', 'legs'], { massKg: 2 }), ['torso', 'arms', 'legs']],
    ['hat', piece(['head'], { massKg: 0.2 }), ['head']],
  ];
  for (const [, item, slots] of worn) c.seatInSlots(item, slots);
  expect(plan.getTemplatePath()).toBe(PLAN);
  expect(worn[3]![1].fitOn(c, c.coveringAt('body.leg.left.foot'))).toEqual(worn[3]![1].fitOn(c));
  const parts = c.getBody()!.getParts().map((p) => p.key);
  expect(c.bodyInsulation().rawValue()).toBeGreaterThan(0.3);

  for (const [name, item] of worn) {
    expect(item.fitOn(c).measurable).toBe(true);
    console.log(`fitOn ${name}: ${cost(2000, () => item.fitOn(c))}`);
  }
  const stack = c.coveringAt('body.leg.left.foot');
  for (const [name, item] of [worn[2]!, worn[3]!]) console.log(`fitOn ${name}, the stack in hand: ${cost(2000, () => item.fitOn(c, stack))}`);
  console.log(`insulationAt, ${parts.length} parts: ${cost(60, () => parts.forEach((p) => c.insulationAt(p)))}`);
  console.log(`bodyInsulation: ${cost(60, () => c.bodyInsulation())}`);
}, 300_000);
