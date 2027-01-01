/**
 * ⭐⭐ The launch world trips nobody: beside the content, off the shipped rows,
 * no place in the lounge, Dave's Bar, Market Street or Saxonberg lists a
 * hazard. What can still be met there is glass somebody dropped, and no shoe a
 * newcomer or the staff wear lets it in.
 */
import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { effectiveRow, effectiveRows, inheritanceIndex, type EffectiveRow } from '@saxonberg/server/pack-roots';
import { Creature } from '@saxonberg/server/mud/lib/creature/Creature';
import { MobileMixin } from '@saxonberg/server/mud/lib/spatial/Mobile';
import { SensorMixin } from '@saxonberg/server/mud/lib/message/Sensor';
import type Fauna from '@saxonberg/server/mud/lib/species/Fauna';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import Place from '@saxonberg/server/mud/lib/stuff/Place';
import Hazard from '@saxonberg/server/mud/platform/thing/Hazard';
import Shards from '@saxonberg/server/mud/platform/thing/Shards';
import Hide from '@saxonberg/server/mud/platform/idea/material/Hide';
import { LocomotionMode } from '@saxonberg/server/mud/platform/idea/LocomotionMode';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { PerceptionApi } from '@saxonberg/server/mud/api/perception';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { WeatherApi } from '@saxonberg/server/mud/api/weather';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import '@saxonberg/server/mud/platform/idea/registry/WorldClockRegistry';
import { makeStuff, stampTemplatePathForTest } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { buildAllModes } from '@saxonberg/server/mud/lib/locomotion/__tests__/test-helpers';
import { setFlatGaits } from '@saxonberg/server/mud/lib/species/__tests__/flat-body';
import { forgetFabrics } from '@saxonberg/server/mud/lib/material/__tests__/fabrics';
import { shoes, standPeoples, type People, type Piece } from '@saxonberg/server/mud/lib/slot/__tests__/sized-people';

// ───────────────────────── the rows ─────────────────────────

const index = inheritanceIndex();
/** A shipped row as the game reads it: its kinds folded in. */
function row(path: string): EffectiveRow {
  const read = effectiveRow(path, index.rows, index.rules);
  if (read.error) throw new Error(`${path}: ${read.error}`);
  return read;
}
const classOf = (path: string): string => row(path).class ?? '';
const said = <T,>(path: string, field: string): T | undefined => row(path).data[field] as T | undefined;
/** Everything a place lists. */
const listed = (place: string): string[] =>
  ['props', 'adornments'].flatMap((k) => said<unknown[]>(place, k) ?? [])
    .map((e) => (typeof e === 'string' ? e : (e as { template?: string }).template ?? '')).filter(Boolean);
const hazardsIn = (place: string): string[] =>
  listed(place).filter((t) => /\/(Hazard|Shards)$/.test(classOf(t)) || said(t, 'standing') !== undefined).sort();
/** Every place a pack ships under `root`, the kinds they are made from among them. */
const placesUnder = (root: string): string[] =>
  effectiveRows(index, { under: root, includeAbstract: true }).map((r) => r.path).filter((p) => p.includes('/place/')).sort();

const BAR = '/world/lounge/place/bar';
/** What a dropped bottle leaves. */
const GLASS = '/nature/thing/broken-glass';

describe('where the shipped world lists a hazard', () => {
  it('⭐⭐ nowhere: not in the lounge or Dave\'s Bar, not on Market Street, not in Saxonberg', () => {
    const places = ['/world/lounge', '/world/eternal-city', '/world/saxonberg'].map(placesUnder);
    for (const under of places) expect(under.length).toBeGreaterThan(2);
    expect(places.flat()).toContain(BAR);
    expect(places.flat()).toContain('/world/eternal-city/place/corner');
    for (const place of places.flat()) expect(hazardsIn(place), place).toEqual([]);
  });
});

// ───────────────────────── the step ─────────────────────────

class Walker extends SensorMixin(MobileMixin(Creature)) {
  static _mixinName = 'LaunchWalker';
}
const BANDS = ['pitch-black', 'very-dim', 'dim', 'lit', 'bright'] as const;
type Band = (typeof BANDS)[number];
let light: Band;
let peoples: Record<People, Fauna>;
let k = 0;

beforeEach(() => {
  installV1QuantityMarshallers();
  buildAllModes();
  const run = makeStuff(() => new LocomotionMode());
  run.setName('run');
  run.setVerb('runs');
  run.setSpeed(row('/platform/idea/LocomotionMode/run').data.speed as number);
  run.setMedium('ground');
  run.setRequiresBodyPlanMode(['walk']);
  stampTemplatePathForTest(run, '/platform/idea/LocomotionMode/run');
  peoples = standPeoples();
  setFlatGaits(peoples.human.getBodyPlan()!, ['walk']);
  light = 'lit';
  vi.spyOn(PerceptionApi, 'lightBandFor').mockImplementation(() => ({ band: light, dark: light === 'pitch-black' || light === 'very-dim' }) as never);
  WorldClockApi._resetForTesting();
  WorldClockApi._setNowProviderForTesting(() => 100_000);
});
afterEach(() => {
  vi.restoreAllMocks();
  forgetFabrics();
  WorldClockApi._resetForTesting();
  WeatherApi._resetForTesting();
  StuffApi.clearAll();
});

/** A material's surface, off its row: how hard, and how it grips. */
function surface(path: string): Hide {
  const m = makeStuff(() => new Hide());
  m.setHardness(Quantity.of(said<number>(path, 'hardness') ?? 1, 'MPa'));
  const grip = said<{ dry: number; wet: number }>(path, 'grip');
  if (grip) m.setGrip(grip);
  stampTemplatePathForTest(m, `/test/launch-surface-${++k}`);
  return m;
}
const MATERIAL = '/nature/idea/material';
const LINEN = `${MATERIAL}/textile/linen`;
const LEATHER = `${MATERIAL}/organic/leather`;
const STEEL = `${MATERIAL}/alloy/steel`;

function walker(who: People, footShare: number, own?: Hide): Walker {
  const c = makeStuff(() => new Walker());
  c.setSpecies(peoples[who]);
  c.setBornStature(peoples[who].getStature() * footShare);
  c.setBornFoot(peoples[who].getFootMean() * footShare);
  stampTemplatePathForTest(c, `/platform/agent/Avatar/launch-${++k}`);
  if (own) vi.spyOn(c, 'soleAt').mockReturnValue({ material: own, shoe: null, tread: 1, condition: 1 });
  return c;
}
/** The canvas pair everybody arrives in, in this body's nearest size. */
async function issued(c: Walker, material: Hide): Promise<Piece> {
  const pair = shoes();
  pair.setMaterial(material);
  await pair.cutToWearer(c);
  c.seatInSlots(pair, ['feet']);
  return pair;
}
/** A shipped hazard as its rows make it; what a foot meets under it is `ground`. */
function hazard(path: string, ground: Hide | null): Hazard | Shards {
  const h = /Shards$/.test(classOf(path)) ? makeStuff(() => new Shards()) : makeStuff(() => new Hazard());
  h.setStanding(said<boolean>(path, 'standing') === true);
  h.setUnderfoot(said<'catch' | 'slick' | ''>(path, 'underfoot') ?? '');
  h.setDifficulty(said<number>(path, 'difficulty') ?? 0);
  const delivery = said<Record<string, unknown>>(path, 'delivery');
  if (delivery) h.setDelivery(delivery as never);
  if (ground) h.setMaterial(ground);
  stampTemplatePathForTest(h, `/test/launch-hazard-${++k}`);
  return h;
}
const FEET = Array.from({ length: 24 }, (_, i) => 0.83 + i * 0.015);

describe('⭐⭐ an ordinary walk', () => {
  /** Everybody there is, in what they were issued. */
  async function everybody(): Promise<Array<{ who: string; body: Walker }>> {
    const canvas = surface(LINEN);
    const place = makeStuff(() => new Place());
    const out: Array<{ who: string; body: Walker }> = [];
    for (const who of Object.keys(peoples) as People[]) {
      for (const share of FEET) {
        const body = walker(who, share);
        await issued(body, canvas);
        ContainmentApi.move(body, place);
        out.push({ who: `${who}, a foot ${share.toFixed(3)} of the mean`, body });
      }
    }
    return out;
  }

  it('glass somebody dropped: no shoe anybody was issued lets it in, and a bare foot is cut', async () => {
    const glass = hazard(GLASS, null);
    for (const { who, body } of await everybody()) expect(body.footOpenToEdge(), who).toBeNull();
    const bare = walker('human', 1, surface(`${MATERIAL}/tissue/skin`));
    ContainmentApi.move(bare, makeStuff(() => new Place()));
    expect(bare.stepClears(glass, 'walk')).toBe(false);
    expect(bare.footOpenToEdge()).not.toBeNull();
  }, 120_000);

  it('⭐ the staff at Dave\'s, over glass a guest dropped: canvas, Tolla\'s own leather boots, and Stew\'s steel feet', async () => {
    const glass = hazard(GLASS, null);
    const place = makeStuff(() => new Place());
    const staff: Walker[] = [];
    for (const [who, material] of [['troll', LINEN], ['human', LINEN], ['dwarf', LEATHER]] as const) {
      // A cut that fits is one drawn for the wearer; a size is off by half a step at the most.
      for (const share of who === 'dwarf' ? [1] : [0.9, 0.96, 1, 1.04]) {
        const c = walker(who, share);
        await issued(c, surface(material));
        staff.push(c);
      }
    }
    staff.push(walker('human', 1, surface(STEEL)));
    for (const c of staff) {
      ContainmentApi.move(c, place);
      vi.spyOn(c, 'burdenBand').mockReturnValue('laden');
      expect(c.stepClears(glass, 'walk') || c.footOpenToEdge() === null, 'is not cut').toBe(true);
    }
  });
});
