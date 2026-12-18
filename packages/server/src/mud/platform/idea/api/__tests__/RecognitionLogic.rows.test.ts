/**
 * ⭐⭐ The rung read over the SHIPPED rows (species W6 follow-up).
 *
 * `RecognitionLogic.rung.test.ts` builds its own tree, so a line missing
 * from the content passes it: the shipped animal kingdom had no `folkName`
 * until W7 found it, and the live game never read the tree for an animal
 * at all. This test stands the real species-and-names rows — the cat, the
 * lambret and the ringtail, and every rung above them — minted the way the
 * species golden mints them (effective data, `extends:` resolved, through
 * the real `TemplateApplier`), with the realm's shipped known-by-sight
 * list, and reads the requirements' two lines off them:
 *
 *   - a newcomer reads the lambret as *something like a cat*;
 *   - in the dark it is *some small animal*.
 *
 * A content line the read needs (a folk name, a mark, a `parent`, the
 * list's entry) going missing fails here.
 */

import '../../../../../test-bootstrap';
import { readFileSync } from 'fs';
import { parse } from 'yaml';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { BeliefStoreMixin } from '../../../../lib/belief/BeliefStore';
import { PerceptionMixin } from '../../../../lib/perception/Perception';
import { SensorMixin } from '../../../../lib/message/Sensor';
import { ContainableMixin } from '../../../../lib/spatial/Containable';
import { NamedMixin } from '../../../../lib/description/Named';
import { VisibleMixin } from '../../../../lib/description/Visible';
import { PerceptibleMixin } from '../../../../lib/description/Perceptible';
import { OrganismMixin } from '../../../../lib/species/Organism';
import { Agent } from '../../../../lib/stuff/Agent';
import { Idea } from '../../../../lib/stuff/Idea';
import { Stuff } from '../../../../lib/stuff/Stuff';
import type Species from '../../../../lib/species/Species';
import { DocumentApi } from '../../../../api/document';
import { MixinApi } from '../../../../api/mixin';
import { PerceptionApi } from '../../../../api/perception';
import { StuffApi } from '../../../../api/stuff';
import { VisionModality } from '../../modalities/VisionModality';
import Animal from '../../species/Animal';
import Domesticate from '../../species/Domesticate';
import BodyPlan from '../../species/BodyPlan';
import Clade from '../../species/Clade';
import TemplateApplier from '../../TemplateApplier';
import { makeStuff, makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import { buildModality } from '../../../../lib/perception/modalities/__tests__/test-helpers';
import { installV1QuantityTagTables } from '../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { effectiveRow, inheritanceIndex } from '../../../../../../scripts/pack-roots';

const SP = '/stuff/idea/species';
const CLADE = '/platform/idea/species/Clade';
const BODY_PLAN = '/platform/idea/species/BodyPlan';
/** The classes the three rows name. */
const CLASSES: Record<string, () => Species> = {
  '/platform/idea/species/Animal': () => new Animal(),
  '/platform/idea/species/Domesticate': () => new Domesticate(),
};
/** Fields whose setter warms a catalogue; applied through the fixture door (the golden's rule). */
const FIXTURE_DOORS = ['body', 'variants', 'phenology'] as const;
/** The realm's list, as species-and-names ships it. */
const REALM_LIST = new URL(
  '../../../../../../../content/species-and-names/content/known-by-sight/realm.yaml',
  import.meta.url,
);

class Viewer extends BeliefStoreMixin(PerceptionMixin(SensorMixin(ContainableMixin(NamedMixin(Idea))))) {}
class Creature extends PerceptibleMixin(VisibleMixin(OrganismMixin(NamedMixin(ContainableMixin(Agent))))) {}

const index = inheritanceIndex();

function rowData(path: string): { cls: string | undefined; data: Record<string, unknown> } {
  const eff = effectiveRow(path, index.rows, index.rules);
  if (eff.error) throw new Error(`${path}: ${eff.error}`);
  return { cls: eff.class ?? undefined, data: (eff.data ?? {}) as Record<string, unknown> };
}

async function applyRow(stuff: Stuff, data: Record<string, unknown>): Promise<void> {
  await makeStuff(() => new TemplateApplier()).apply(stuff, data, { mode: 'mint' });
}

/** A shipped species row, and every rung above it, made resident from their own rows. */
async function stand(path: string): Promise<Species> {
  const { cls, data } = rowData(path);
  const make = cls !== undefined ? CLASSES[cls] : undefined;
  if (!make) throw new Error(`${path}: class ${String(cls)} is not one this test stands`);
  for (let c: unknown = data.clade; typeof c === 'string' && StuffApi.findByTemplatePath(c) === undefined; ) {
    const rung = rowData(c);
    if (rung.cls !== CLADE) throw new Error(`${c} is cited as a rung and is not a Clade (${String(rung.cls)})`);
    const clade = makeStuffAtPath(() => new Clade(), c);
    await applyRow(clade, rung.data);
    c = rung.data.parent;
  }
  if (typeof data._bodyPlanPath === 'string' && StuffApi.findByTemplatePath(data._bodyPlanPath) === undefined) {
    const plan = rowData(data._bodyPlanPath);
    if (plan.cls !== BODY_PLAN) throw new Error(`${data._bodyPlanPath} is not a body plan`);
    makeStuffAtPath(() => {
      const p = new BodyPlan();
      if (typeof plan.data.baseMass === 'number') p.setBaseMass(plan.data.baseMass);
      if (typeof plan.data.baseStature === 'number') p.setBaseStature(plan.data.baseStature);
      return p;
    }, data._bodyPlanPath);
  }
  for (const t of (data.smells ?? []) as { aroma?: unknown }[]) {
    if (typeof t?.aroma === 'string') PerceptionApi.aromas().remember(t.aroma, { threshold: 1 }, null);
  }
  const sp = makeStuffAtPath(make, path);
  const minted = { ...data };
  for (const f of FIXTURE_DOORS) delete minted[f];
  await applyRow(sp, minted);
  sp.applyBody((data.body as never) ?? null);
  sp.applyVariants((data.variants as never) ?? null);
  if (MixinApi.hasPhenology(sp)) sp.applyPhenology((data.phenology as never) ?? null);
  return sp;
}

/** The light, as `canSee` answers it: `lit` every detail, `dark` a figure only. */
let light: 'lit' | 'dark' = 'lit';
let lambret: Species;
let n = 0;

function newcomer(): Viewer {
  return makeStuffAtPath(() => new Viewer(), `/v/newcomer-${n++}`);
}

function beast(): Creature {
  const b = makeStuffAtPath(() => new Creature(), `/obj/lambret-${n++}`);
  b.setSpecies(lambret);
  return b;
}

beforeAll(async () => {
  StuffApi.clearAll();
  installV1QuantityTagTables();
  buildModality('vision');
  vi.spyOn(VisionModality.prototype, 'canSee').mockImplementation(
    (_v, _t, detail = 'figure') => light === 'lit' || detail === 'shape' || detail === 'figure',
  );
  const realm = parse(readFileSync(REALM_LIST, 'utf8')) as { knows: string[] };
  vi.spyOn(DocumentApi, 'read').mockResolvedValue({ getData: () => realm } as never);
  await Stuff._recognitionFace()!.warmRungRead();
  await stand(`${SP}/cat`);
  await stand(`${SP}/ringtail`);
  lambret = await stand(`${SP}/lambret`);
});

afterAll(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('the shipped tree — the lambret, read by a newcomer', () => {
  it('⭐ in good light: *something like a cat* (the procyonid rung, known by sight)', () => {
    light = 'lit';
    expect(beast().describeFor(newcomer())).toBe('something like a cat');
  });

  it('⭐ in the dark: *some small animal* (the animal kingdom\'s folk name, sized)', () => {
    light = 'dark';
    expect(beast().describeFor(newcomer())).toBe('some small animal');
  });
});
