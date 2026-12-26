/**
 * ⭐⭐ Where the shipped world may trip you, and that a newcomer never comes to
 * grief there. Beside the content, off the shipped rows: the lounge and
 * Saxonberg list no hazard at all; Market Street lists two and Dave's Bar two;
 * and by the engine's own step, over the eight peoples, every foot there is
 * and a year of weather, somebody sober who WALKS in the shoes they were
 * issued never goes down, by day, by lamplight or with every lamp out.
 */
import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { Creature } from '@saxonberg/server/mud/lib/creature/Creature';
import { MobileMixin } from '@saxonberg/server/mud/lib/spatial/Mobile';
import { SensorMixin } from '@saxonberg/server/mud/lib/message/Sensor';
import type Fauna from '@saxonberg/server/mud/lib/species/Fauna';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import Place from '@saxonberg/server/mud/lib/stuff/Place';
import Hazard from '@saxonberg/server/mud/platform/thing/Hazard';
import Shards from '@saxonberg/server/mud/platform/thing/Shards';
import Stone from '@saxonberg/server/mud/platform/idea/material/Stone';
import Hide from '@saxonberg/server/mud/platform/idea/material/Hide';
import { LocomotionMode } from '@saxonberg/server/mud/platform/idea/LocomotionMode';
import { DEFAULT_CLIMATE_SITE } from '@saxonberg/server/mud/lib/weather/WeatherType';
import { CelestialApi } from '@saxonberg/server/mud/api/celestial';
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
import { shippedChart, shoes, standPeoples, type People, type Piece } from '@saxonberg/server/mud/lib/slot/__tests__/sized-people';

// ───────────────────────── the rows ─────────────────────────

const PACKS = fileURLToPath(new URL('../../../../', import.meta.url));
type Row = { extends?: string; class?: string; data?: Record<string, unknown> };
const files = new Map<string, Row>();
function row(path: string): Row {
  const had = files.get(path);
  if (had) return had;
  const file = readdirSync(PACKS).map((p) => join(PACKS, p, 'content', `${path}.yaml`)).find(existsSync);
  if (!file) throw new Error(`no pack ships ${path}`);
  const read = YAML.parse(readFileSync(file, 'utf8')) as Row;
  files.set(path, read);
  return read;
}
const lineage = (path: string): Row[] => {
  const own = row(path);
  return own.extends ? [own, ...lineage(own.extends)] : [own];
};
const classOf = (path: string): string => lineage(path).find((r) => r.class)?.class ?? '';
/** A field as the row's lineage says it, nearest first. */
const said = <T,>(path: string, field: string): T | undefined => lineage(path).find((r) => r.data?.[field] !== undefined)?.data?.[field] as T | undefined;
/** Everything a place lists, its kinds' included. */
const listed = (place: string): string[] =>
  lineage(place).flatMap((r) => ['props', 'adornments'].flatMap((k) => (r.data?.[k] as unknown[] | undefined) ?? []))
    .map((e) => (typeof e === 'string' ? e : (e as { template?: string }).template ?? '')).filter(Boolean);
const hazardsIn = (place: string): string[] =>
  listed(place).filter((t) => /\/(Hazard|Shards)$/.test(classOf(t)) || said(t, 'standing') !== undefined).sort();
/** Every place a pack ships under `root`. */
function placesUnder(root: string): string[] {
  const out: string[] = [];
  for (const pack of readdirSync(PACKS)) {
    const base = join(PACKS, pack, 'content');
    if (!existsSync(join(base, root))) continue;
    for (const f of readdirSync(join(base, root), { recursive: true }) as string[]) {
      if (/(^|\/)place\/.*\.yaml$/.test(f)) out.push(`${root}/${f.replace(/\.yaml$/, '')}`);
    }
  }
  return out.sort();
}

const BAR = '/world/lounge/place/bar';
const COBBLE = '/world/eternal-city/thing/footing/loose-cobble';
const WET = '/world/eternal-city/thing/footing/wet-stone';
const BOTTLE = '/world/lounge/thing/shards/broken-bottle';
const SPILL = '/world/lounge/thing/footing/spill';

describe('where the shipped world lists a hazard', () => {
  it('⭐⭐ nowhere in the lounge or its rooms, and nowhere in Saxonberg', () => {
    const lounge = placesUnder('/world/lounge');
    const saxonberg = placesUnder('/world/saxonberg');
    expect(lounge).toContain('/world/lounge/place/lounge');
    expect(lounge).toContain(BAR);
    expect(saxonberg.length).toBeGreaterThan(15);
    for (const place of [...lounge.filter((p) => p !== BAR), ...saxonberg]) expect(hazardsIn(place), place).toEqual([]);
  });

  it('⭐ Dave\'s Bar: a broken bottle and a spill, some of the time, and nobody\'s', () => {
    expect(hazardsIn(BAR)).toEqual([SPILL, BOTTLE]);
    for (const h of [BOTTLE, SPILL]) {
      const presence = said<{ every: number; share: number }>(h, 'presence')!;
      expect(presence.share, h).toBeGreaterThan(0);
      expect(presence.share, h).toBeLessThan(0.5);
      expect(said(h, 'placedBy'), h).toBeUndefined();
    }
    expect(said(BOTTLE, 'longDescription')).toBe('A broken bottle lies in pieces by the stools.');
    expect(said('/world/lounge/thing/bar-floor', 'longDescription')).toBe('Old boards, sticky by the bar.');
    // Only sometimes there, so nobody's to pocket; what somebody drops is.
    const pieces = makeStuff(() => new Shards());
    expect(pieces.isFixedInPlace()).toBe(false);
    pieces.setPresence(said(BOTTLE, 'presence')!);
    expect(pieces.isFixedInPlace()).toBe(true);
  });

  it('⭐ Market Street: one loose cobble, and the setts when they are wet, on every stretch of it and nowhere else there', () => {
    for (const place of placesUnder('/world/eternal-city')) {
      const street = lineage(place).some((r) => r === row('/world/eternal-city/place/kind/street'));
      expect(hazardsIn(place), place).toEqual(street ? [COBBLE, WET] : []);
      if (street) expect(said(place, 'floor'), place).toEqual({ material: '/stuff/idea/material/rock/granite', worked: true });
    }
    expect(said(WET, 'presence')).toEqual({ when: 'wet' });
  });
});

// ───────────────────────── the step ─────────────────────────

class Walker extends SensorMixin(MobileMixin(Creature)) {
  static _mixinName = 'LaunchWalker';
}
const BANDS = ['pitch-black', 'very-dim', 'dim', 'lit', 'bright'] as const;
type Band = (typeof BANDS)[number];
/** The realm's lux bands, as its quantity tags state them. */
const bandOf = (lux: number): Band => (lux < 1 ? 'pitch-black' : lux < 5 ? 'very-dim' : lux < 20 ? 'dim' : lux < 60 ? 'lit' : 'bright');
let light: Band;
let peoples: Record<People, Fauna>;
let k = 0;

beforeEach(() => {
  installV1QuantityMarshallers();
  buildAllModes();
  const run = makeStuff(() => new LocomotionMode());
  run.setName('run');
  run.setVerb('runs');
  run.setSpeed(row('/platform/idea/LocomotionMode/run').data!.speed as number);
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
const MATERIAL = '/stuff/idea/material';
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
function hazard(path: string, ground: Hide | Stone | null): Hazard | Shards {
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
const granite = (): Hide => surface(`${MATERIAL}/rock/granite`);
/** Water has no surface of its own to hold a foot, so nothing stands in for it. */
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
  const downIn = (all: Array<{ who: string; body: Walker }>, h: Hazard | Shards, mode: string): string[] =>
    all.filter(({ body }) => !body.stepClears(h, mode)).map(({ who }) => who);

  it('Market Street: nobody goes down at a walk in any light, wet or dry; the table, over a year of weather', async () => {
    const all = await everybody();
    expect(all).toHaveLength(8 * FEET.length);
    expect(shippedChart().sizes('shoes')).toHaveLength(5);
    const [cobble, wet] = [hazard(COBBLE, null), hazard(WET, granite())];

    // A year at the realm's latitude, every two hours: the light, and what is on the setts.
    const HOUR = 3600;
    const day = 24 * HOUR;
    const at = (t: number) => Quantity.of(t, 's');
    const hours = new Map<string, number>();
    let snowDays = 0;
    const count = (key: string): void => void hours.set(key, (hours.get(key) ?? 0) + 2);
    for (let t = 400 * day; t < 760 * day; t += 2 * HOUR) {
      const sky = CelestialApi.skyFactorAt(t, DEFAULT_CLIMATE_SITE.latitudeDeg);
      const lampsBurn = sky < 0.1;
      const lit = bandOf(80 * sky + (lampsBurn ? 400 / 16 : 0));
      const unlit = bandOf(80 * sky);
      const fell = WeatherApi.precipitationBetween(at(t - 6 * HOUR), at(t + 1), null, DEFAULT_CLIMATE_SITE);
      if (t % day === 0 && WeatherApi.snowCoverAt(DEFAULT_CLIMATE_SITE, null, at(t)).depthM > 0) snowDays += 1;
      const ground = fell.liquid.rawValue() > 0 ? 'wet' : fell.frozen.rawValue() > 0 ? 'snowing' : 'dry';
      count(`${lit}|${ground}`);
      if (unlit !== lit) count(`${unlit} (every lamp out)|${ground}`);
    }
    // The same step comes out the same, so each light and hazard is asked once.
    const asked = new Map<string, string[]>();
    const down = (h: Hazard, mode: string): string[] => {
      const key = `${light}|${h === cobble ? 'cobble' : 'wet'}|${mode}`;
      if (!asked.has(key)) asked.set(key, downIn(all, h, mode));
      return asked.get(key)!;
    };
    const table: string[] = ['light | ground | hours a year | down at a walk | down at a run'];
    for (const [key, n] of [...hours].sort()) {
      const [band, ground] = key.split('|') as [string, string];
      light = band.split(' (')[0] as Band;
      const things = ground === 'dry' ? [cobble] : [cobble, wet];
      const walk = new Set(things.flatMap((h) => down(h, 'walk')));
      const run = new Set(things.flatMap((h) => down(h, 'run')));
      table.push(`${band} | ${ground} | ${n} | ${walk.size} of ${all.length} | ${run.size} of ${all.length}`);
      expect([...walk], key).toEqual([]);
    }
    console.log(`${table.join('\n')}\nsnow lies on ${snowDays} mornings of 360; Market Street lists no ice.`);
    // …and in every light there is, whether the year had it or not.
    for (light of BANDS) for (const h of [cobble, wet]) expect(down(h, 'walk'), light).toEqual([]);
    // It is there to be met: a run with every lamp out, and a run in drink.
    light = 'pitch-black';
    expect(downIn(all, cobble, 'run')).toHaveLength(all.length);
    light = 'lit';
    for (const { body } of all) vi.spyOn(body, 'getBAC').mockReturnValue(Quantity.of(0.16, 'g/dL') as never);
    expect(downIn(all, cobble, 'run').length).toBeGreaterThan(all.length / 2);
  }, 120_000);

  it('Dave\'s Bar: nobody goes down at a walk, and no shoe lets the glass in; a run may slip, and a bare foot is cut', async () => {
    const all = await everybody();
    const [spill, bottle] = [hazard(SPILL, null), hazard(BOTTLE, null)];
    // Water: a thing with a stuff that has no solid surface.
    vi.spyOn(spill, 'getFootingSurface').mockReturnValue(null);
    for (light of ['dim', 'lit', 'bright'] as const) expect(downIn(all, spill, 'walk'), light).toEqual([]);
    light = 'lit';
    const runs = downIn(all, spill, 'run').length;
    expect(runs).toBeGreaterThan(0);
    for (const { who, body } of all) expect(body.footOpenToEdge(), who).toBeNull();
    // One drink does not do it.
    for (const { body } of all) vi.spyOn(body, 'getBAC').mockReturnValue(Quantity.of(0.04, 'g/dL') as never);
    expect(downIn(all, spill, 'walk')).toEqual([]);
    for (const { body } of all) vi.spyOn(body, 'getBAC').mockReturnValue(Quantity.of(0.2, 'g/dL') as never);
    const drunk = downIn(all, spill, 'walk').length;
    expect(drunk).toBe(all.length);
    console.log(`the spill: ${runs} of ${all.length} down at a sober run; ${drunk} at a walk on 0.2 g/dL, none on 0.04`);
    const bare = walker('human', 1, surface(`${MATERIAL}/tissue/skin`));
    ContainmentApi.move(bare, makeStuff(() => new Place()));
    expect(bare.stepClears(bottle, 'walk')).toBe(false);
    expect(bare.footOpenToEdge()).not.toBeNull();
  }, 120_000);

  it('⭐ the staff, all shift, laden: canvas, Tolla\'s own leather boots, and Stew\'s steel feet', async () => {
    const [spill, bottle] = [hazard(SPILL, null), hazard(BOTTLE, null)];
    vi.spyOn(spill, 'getFootingSurface').mockReturnValue(null);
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
      expect(c.stepClears(spill, 'walk'), 'keeps their feet').toBe(true);
      expect(c.stepClears(bottle, 'walk') || c.footOpenToEdge() === null, 'is not cut').toBe(true);
    }
  });
});
