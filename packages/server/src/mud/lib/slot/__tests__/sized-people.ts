/**
 * ⭐ People to cut clothes for: a biped with feet and the SHIPPED size chart,
 * and the eight peoples a player may be, at their shipped heights and
 * weights. Shared by every test of sizes.
 */
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { SizeChart } from '../SizeChart';
import { WearableMixin } from '../Wearable';
import { SlottableMixin } from '../Slottable';
import { ConstructedMixin } from '../../material/Constructed';
import Good from '../../stuff/Good';
import Fauna from '../../species/Fauna';
import BodyPlan from '../../../platform/idea/species/BodyPlan';
import Fiber from '../../../platform/idea/material/Fiber';
import { Quantity } from '../../quantity';
import { setFlatParts } from '../../species/__tests__/flat-body';
import { rememberFabric, fabricPath } from '../../material/__tests__/fabrics';
import { makeStuff, stampTemplatePathForTest } from '../../security/__tests__/test-setup';

const SPECIES = fileURLToPath(new URL('../../../../../../content/species-and-names/content/', import.meta.url));
const read = (rel: string): Record<string, unknown> => YAML.parse(readFileSync(`${SPECIES}${rel}.yaml`, 'utf8')) as Record<string, unknown>;

export const CHART = '/species-and-names/size-charts/biped';
export const PLAN = '/stuff/idea/species/BodyPlan/biped';
const HOMO = '/stuff/idea/species/animalia/chordata/mammalia/primates/hominidae/homo';
/** The eight peoples `embody species` offers, by name. */
export const PEOPLES = {
  human: `${HOMO}/sapiens`,
  elf: `${HOMO}/longaevus`,
  dwarf: `${HOMO}/robustus`,
  halfling: `${HOMO}/parvus`,
  gnome: `${HOMO}/gnomus`,
  orc: `${HOMO}/orcus`,
  tiefling: `${HOMO}/infernalis`,
  troll: `${HOMO}/trollius`,
} as const;
export type People = keyof typeof PEOPLES;

export const shippedChart = (): SizeChart => new SizeChart(CHART, read('size-charts/biped'));

/** Stand the plan, the chart and the peoples; needs a clean registry. */
export function standPeoples(): Record<People, Fauna> {
  rememberFabric({ key: 'woven', layerBand: 0, loft: 0.1, weaveDensity: 0.75, drape: 0.6 });
  rememberFabric({ key: 'knit', layerBand: 0, loft: 0.45, weaveDensity: 0.35, drape: 0.8, stretch: 1.45 });
  const plan = makeStuff(() => new BodyPlan());
  const row = read(PLAN.slice(1)).data as { baseMass: number; baseStature: number; sizeChart: string };
  if (row.sizeChart !== CHART) throw new Error(`the biped names ${row.sizeChart}`);
  plan.setBaseMass(row.baseMass);
  plan.setBaseStature(row.baseStature);
  plan.setSlots([
    { name: 'torso', accepts: 'WearableMixin', capacity: 4, covers: ['body.torso'] },
    { name: 'feet', accepts: 'WearableMixin', capacity: 4, covers: ['body.leg.left.foot', 'body.leg.right.foot'] },
    { name: 'neck', accepts: 'WearableMixin' },
    { name: 'hand:left', accepts: 'WieldableMixin', bodyPart: 'body.hand.left' },
    { name: 'hand:right', accepts: 'WieldableMixin', bodyPart: 'body.hand.right' },
  ]);
  setFlatParts(plan, [
    { key: 'body.torso', parent: null, tissues: [] },
    ...['left', 'right'].flatMap((side) => [
      { key: `body.hand.${side}`, parent: 'body.torso', serves: ['manipulation'], tissues: [] },
      { key: `body.leg.${side}`, parent: 'body.torso', serves: ['locomotion'], tissues: [] },
      { key: `body.leg.${side}.foot`, parent: `body.leg.${side}`, tissues: [] },
    ]),
  ]);
  plan.applySizeChart(CHART, shippedChart());
  stampTemplatePathForTest(plan, PLAN);
  const out = {} as Record<People, Fauna>;
  for (const [name, path] of Object.entries(PEOPLES) as [People, string][]) {
    const data = read(path.slice(1)).data as { adultMass: number; stature: number; commonNames: string[] };
    const species = makeStuff(() => new Fauna());
    species.setBodyPlan(plan);
    species.setAdultMass(data.adultMass);
    species.setStature(data.stature);
    species.setCommonNames(data.commonNames);
    species.setBodyLoci({ foot: { spread: 0.045 } }); // the hominid kind's
    stampTemplatePathForTest(species, path);
    out[name] = species;
  }
  return out;
}

export class Piece extends WearableMixin(SlottableMixin(ConstructedMixin(Good))) {}

let n = 0;
/** A garment claiming `slots`, of a cloth that hardly gives. */
export function piece(slots: string[], opts: { knit?: boolean; massKg?: number } = {}): Piece {
  const g = makeStuff(() => new Piece());
  const cloth = makeStuff(() => new Fiber());
  cloth.setDensity(Quantity.of(1310, 'kg/m³'));
  stampTemplatePathForTest(cloth, `/stuff/idea/material/textile/sized-${n++}`);
  g.setMaterial(cloth);
  g.setMass(Quantity.of(opts.massKg ?? 0.6, 'kg'));
  g.setConstructionForm(fabricPath(opts.knit ? 'knit' : 'woven'));
  g.setSlotClaim(PLAN, slots);
  return g;
}
export const shoes = (): Piece => piece(['feet']);
export const socks = (): Piece => piece(['feet'], { knit: true, massKg: 0.1 });
export const shirt = (): Piece => piece(['torso']);
