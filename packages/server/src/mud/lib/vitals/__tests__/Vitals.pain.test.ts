/**
 * ⭐⭐ Pain — a DERIVED read (pain D1–D7). Nothing stores it: the body's
 * wounds and the conditions that declare `pain`, each through its nerves,
 * combined (the worst sets the band, the rest lift it at most half again),
 * scaled by one minus the strongest relief. Unconscious feels nothing.
 *
 * The four calibration constraints of D2 are pinned here, because they are
 * what the dials are FOR: a splintable fracture can read agony and set
 * reads sore; willow tea drops exactly one band; a rupture at its
 * threshold hurts and under tea is sore; frozen frostbite is numb and
 * rewarmed it burns.
 */

import '../../../../test-bootstrap';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Creature } from '../../creature/Creature';
import Species from '../../../platform/idea/species/Species';
import BodyPlan from '../../../platform/idea/species/BodyPlan';
import Condition, { HARM_DEFAULTS } from '../../../platform/idea/Condition';
import type { Trauma, TraumaType } from '../../../platform/idea/Condition';
import { StuffApi } from '../../../api/stuff';
import { BODY_CAPACITIES } from '../BodyCapacity';
import { makeStuff, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { standMaterials, TEST_TISSUES } from '../../material/__tests__/materials';
import { setFlatParts } from '../../species/__tests__/flat-body';

const TEA = '/platform/idea/Condition/test/pain-tea';
const DRINK = '/platform/idea/Condition/test/pain-drink';
const VENOM = '/platform/idea/Condition/test/pain-venom';
const EAR = '/platform/idea/Condition/test/pain-ear';
const NOWHERE = '/platform/idea/Condition/test/pain-nowhere';
const KNOCKOUT = '/platform/idea/Condition/test/pain-knockout';

function seedRow(path: string, signature: unknown[]): void {
  if (StuffApi.findByTemplatePath(path)) return;
  const c = makeStuff(() => new Condition());
  c.setSignature(signature as never);
  stampTemplatePathForTest(c, path);
}

let seq = 0;
/** A torso with a head, a liver, a spine (upper over lower), arms with
 * hands, legs with feet. */
function person(): Creature {
  const id = seq++;
  const plan = makeStuff(() => new BodyPlan());
  plan.setName('pain-person');
  setFlatParts(plan, [
    { key: 'body.torso', parent: null, tissues: [] },
    { key: 'body.head', parent: 'body.torso', tissues: [] },
    {
      key: 'body.head.brain',
      parent: 'body.head',
      governs: ['consciousness'],
      tissues: [{ tissuePath: '/stuff/idea/material/tissue/flesh', share: 1.0 }],
    },
    { key: 'body.torso.liver', parent: 'body.torso', governs: ['clearance'], tissues: [] },
    { key: 'body.torso.spine.upper', parent: 'body.torso', tissues: [] },
    { key: 'body.torso.spine.lower', parent: 'body.torso.spine.upper', tissues: [] },
    { key: 'body.arm.left', parent: 'body.torso', innervatedBy: ['body.torso.spine.upper'], tissues: [] },
    { key: 'body.arm.left.hand', parent: 'body.arm.left', serves: ['manipulation'], tissues: [] },
    { key: 'body.leg.left', parent: 'body.torso', serves: ['locomotion'], innervatedBy: ['body.torso.spine.lower'], tissues: [] },
    { key: 'body.leg.left.foot', parent: 'body.leg.left', tissues: [] },
  ]);
  stampTemplatePathForTest(plan, `/stuff/idea/species/BodyPlan/pain-${id}`);
  const species = makeStuff(() => new Species());
  species.setBodyPlan(plan);
  stampTemplatePathForTest(species, `/stuff/idea/species/test/pain-${id}`);
  const c = makeStuff(() => new Creature());
  c.setSpecies(species);
  return c;
}

function wound(type: TraumaType, site: string, severity: number, dressed = false): Trauma {
  return { kind: 'trauma', type, site, severity, ...(dressed ? { dressed: true } : {}) };
}

function dose(c: Creature, path: string, stage = 1): void {
  c.afflict({ kind: 'affliction', templatePath: path, stage, elapsed: 0 });
}

describe('pain — the felt read', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    standMaterials(TEST_TISSUES);
    seedRow(TEA, [{ kind: 'analgesia', relief: 0.6 }]);
    seedRow(DRINK, [
      { kind: 'analgesia', relief: 0.3, atStage: 2 },
      { kind: 'analgesia', relief: 0.5, atStage: 3 },
      { kind: 'analgesia', relief: 0.7, atStage: 4 },
    ]);
    seedRow(VENOM, [{ kind: 'pain', perSeverity: 0.5, character: 'a burning ache' }]);
    seedRow(EAR, [{ kind: 'pain', perSeverity: 1.2, character: 'a pressing ache', site: 'body.head' }]);
    seedRow(NOWHERE, [{ kind: 'pain', perSeverity: 1.2, character: 'an ache', site: 'body.tail' }]);
    seedRow(KNOCKOUT, [{ kind: 'sedation', atStage: 1 }]);
  });
  afterEach(() => StuffApi.clearAll());

  it('a whole body feels nothing, and has no word', () => {
    const c = person();
    expect(c.feltPain()).toEqual({ band: 'none', hurts: [], dulled: false });
    expect(c.painSign()).toBeNull();
  });

  it('every wound type declares its pain on the closed table', () => {
    for (const type of Object.keys(HARM_DEFAULTS.PAIN_PER_SEVERITY)) {
      expect(HARM_DEFAULTS.PAIN_CHARACTER[type], type).toBeTruthy();
    }
    expect(Object.keys(HARM_DEFAULTS.PAIN_PER_SEVERITY)).toHaveLength(10);
  });

  it('a cut on the foot is felt there, with its character', () => {
    const c = person();
    c.afflict(wound('laceration', 'body.leg.left.foot', 1.5)); // 1.2
    const read = c.feltPain();
    expect(read.band).toBe('hurting');
    expect(read.hurts).toEqual([
      { place: 'left foot', deep: false, character: 'a stinging pain', band: 'hurting' },
    ]);
    expect(c.painSign()).toBe('wincing');
  });

  it('a small wound is sore, and sore shows nothing to anyone', () => {
    const c = person();
    c.afflict(wound('contusion', 'body.arm.left', 1.5)); // 0.6
    expect(c.feltPain().band).toBe('sore');
    expect(c.painSign()).toBeNull();
  });

  it('⭐ constraint 1 — a splintable fracture can read agony; set, it is sore', () => {
    const c = person();
    c.afflict(wound('fracture', 'body.arm.left', 1.3));
    expect(1.3).toBeLessThan(HARM_DEFAULTS.COMPOUND_FRACTURE_SEVERITY);
    expect(c.feltPain().band).toBe('agony');
    expect(c.painSign()).toBe('agony');
    const set = person();
    set.afflict(wound('fracture', 'body.arm.left', 1.3, true));
    expect(set.feltPain().band).toBe('sore');
  });

  it('⭐ constraint 2 — willow tea drops exactly one band across each band', () => {
    const at = HARM_DEFAULTS.PAIN_BAND_AT;
    expect(at.agony).toBeCloseTo(at.hurting / (1 - 0.6), 9);
    const cases: [number, string, string][] = [
      // laceration 0.8/sev: totals 0.48 · 1.2 · 2.8
      [0.6, 'sore', 'none'],
      [1.5, 'hurting', 'sore'],
      [3.5, 'agony', 'hurting'],
    ];
    for (const [sev, before, after] of cases) {
      const c = person();
      c.afflict(wound('laceration', 'body.arm.left.hand', sev));
      expect(c.feltPain().band, `sev ${sev}`).toBe(before);
      dose(c, TEA);
      expect(c.feltPain().band, `sev ${sev} under tea`).toBe(after);
    }
  });

  it('⭐ constraint 3 — an interior rupture hurts DEEP in a region, and tea takes the wince', () => {
    const c = person();
    c.afflict(wound('rupture', 'body.torso.liver', 1));
    const read = c.feltPain();
    expect(read.band).toBe('hurting');
    expect(read.hurts[0]).toMatchObject({ place: 'torso', deep: true, character: 'a deep ache' });
    expect(c.painSign()).toBe('wincing');
    dose(c, TEA);
    expect(c.feltPain()).toMatchObject({ band: 'sore', dulled: true });
    expect(c.painSign()).toBeNull();
  });

  it('⭐ constraint 4 — frozen frostbite is numb; rewarmed it burns', () => {
    const c = person();
    c.afflict(wound('frostbite', 'body.arm.left.hand', 1.8));
    expect(c.feltPain().band).toBe('none');
    const warmed = person();
    warmed.afflict(wound('frostbite', 'body.arm.left.hand', 1.8, true));
    expect(warmed.feltPain().band).toBe('agony');
    expect(warmed.feltPain().hurts[0]?.character).toBe('a burning pain');
  });

  it('treatment eases: a dressed cut hurts less than an open one', () => {
    const open = person();
    open.afflict(wound('laceration', 'body.arm.left', 1.4)); // 1.12 hurting
    const dressed = person();
    dressed.afflict(wound('laceration', 'body.arm.left', 1.4, true)); // 0.91 sore
    expect(open.feltPain().band).toBe('hurting');
    expect(dressed.feltPain().band).toBe('sore');
  });

  it('the combine rule — the worst sets it, many small hurts lift it at most half again', () => {
    const c = person();
    // worst 0.8 (sore); 10 others at 0.48 each: 0.2 × 4.8 = 0.96 → capped at 0.4
    c.afflict(wound('laceration', 'body.arm.left', 1));
    for (let i = 0; i < 10; i++) c.afflict(wound('laceration', 'body.leg.left', 0.6));
    expect(c.feltPain().band).toBe('hurting'); // 1.2, not 1.76
    const lone = person();
    lone.afflict(wound('laceration', 'body.arm.left', 1));
    expect(lone.feltPain().band).toBe('sore');
    // Hurts are listed worst first.
    expect(c.feltPain().hurts[0]?.place).toBe('left arm');
  });

  it('⭐ nerves — a cut lower spine numbs the leg, never the arm', () => {
    const c = person();
    c.afflict(wound('fracture', 'body.torso.spine.lower', 3));
    c.afflict(wound('laceration', 'body.leg.left.foot', 1.5));
    c.afflict(wound('laceration', 'body.arm.left.hand', 1.5));
    const places = c.feltPain().hurts.map((h) => h.place);
    expect(places).toContain('left hand');
    expect(places).not.toContain('left foot');
    // The broken spine itself still hurts, deep in the back.
    expect(c.feltPain().hurts.some((h) => h.deep && h.place === 'torso')).toBe(true);
  });

  it('⭐ nerves — a HIGH cut numbs the legs too (the lower spine hangs off the upper)', () => {
    const c = person();
    c.afflict(wound('laceration', 'body.torso.spine.upper', 3));
    c.afflict(wound('laceration', 'body.leg.left.foot', 1.5));
    c.afflict(wound('laceration', 'body.arm.left.hand', 1.5));
    const places = c.feltPain().hurts.map((h) => h.place);
    expect(places).not.toContain('left foot');
    expect(places).not.toContain('left hand');
  });

  it('a spine that is only hurt passes pain whole (no partial neuropathy)', () => {
    const c = person();
    c.afflict(wound('fracture', 'body.torso.spine.lower', 1.5));
    c.afflict(wound('laceration', 'body.leg.left.foot', 1.5));
    expect(c.feltPain().hurts.map((h) => h.place)).toContain('left foot');
  });

  it('unconscious feels and shows nothing', () => {
    const c = person();
    c.afflict(wound('fracture', 'body.arm.left', 1.3));
    dose(c, KNOCKOUT);
    expect(c.feltPain().band).toBe('none');
    expect(c.painSign()).toBeNull();
  });

  it('a drink dulls from its second band, more the deeper', () => {
    const relief = (stage: number): number => {
      const c = person();
      dose(c, DRINK, stage);
      return c.analgesiaRelief();
    };
    expect(relief(1)).toBe(0);
    expect(relief(2)).toBeCloseTo(0.3, 9);
    expect(relief(3)).toBeCloseTo(0.5, 9);
    expect(relief(4)).toBeCloseTo(0.7, 9);
    const c = person();
    c.afflict(wound('laceration', 'body.arm.left', 1.5)); // 1.2 hurting
    dose(c, DRINK, 3);
    expect(c.feltPain()).toMatchObject({ band: 'sore', dulled: true });
  });

  it('a condition that declares pain hurts — with no place, at its site, or none if the body lacks it', () => {
    const v = person();
    dose(v, VENOM, 2);
    expect(v.feltPain().hurts).toEqual([
      { place: null, deep: false, character: 'a burning ache', band: 'hurting' },
    ]);
    const e = person();
    dose(e, EAR);
    expect(e.feltPain().hurts[0]).toMatchObject({ place: 'head', deep: false });
    const n = person();
    dose(n, NOWHERE);
    expect(n.feltPain().hurts[0]).toMatchObject({ place: null, band: 'hurting' });
  });

  it('⭐⭐ AC 12 — relief changes what is FELT, never what the body can do', () => {
    const read = (c: Creature): unknown => ({
      fn: ['body.arm.left', 'body.arm.left.hand', 'body.leg.left', 'body.torso.liver'].map((k) => c.functionAt(k)),
      cap: BODY_CAPACITIES.map((k) => c.capacity(k)),
      band: c.getConditionBand(),
      expr: c.expressionSuppression(),
    });
    const a = person();
    const b = person();
    for (const c of [a, b]) {
      c.afflict(wound('fracture', 'body.arm.left', 1.3));
      c.afflict(wound('rupture', 'body.torso.liver', 1));
    }
    dose(b, TEA);
    expect(b.feltPain().band).not.toBe(a.feltPain().band);
    expect(read(b)).toEqual(read(a));
  });
  it('⭐ look — yourself: each hurt and the dulling; anyone else: the sign, never soreness', () => {
    const look = (host: Creature, viewer: Creature): string => host.getMarkupLong(viewer);
    const me = person();
    const other = person();
    me.afflict(wound('rupture', 'body.torso.liver', 1));
    expect(look(me, me)).toContain('You feel a deep ache somewhere deep in your torso.');
    expect(look(me, other)).toContain('They are wincing.');
    expect(look(me, other)).not.toContain('You feel');
    dose(me, TEA);
    expect(look(me, me)).toContain('The pain is dulled.');
    expect(look(me, other)).not.toContain('wincing');
    const broken = person();
    broken.afflict(wound('fracture', 'body.arm.left', 1.3));
    expect(look(broken, other)).toContain('They are in agony.');
    const sore = person();
    sore.afflict(wound('contusion', 'body.arm.left', 1.5));
    expect(look(sore, other)).not.toMatch(/wincing|agony/);
    expect(look(sore, sore)).toContain('You feel an ache in your left arm.');
  });
  it('⭐ a blunt blow can break a bone a splint will set — the compound line is above the break line', () => {
    // The shipped blunt fracture threshold, read from its settings row.
    const rows = YAML.parse(
      readFileSync(fileURLToPath(new URL('../../../../../../content/platform/content/settings/body/response.yaml', import.meta.url)), 'utf8'),
    ).settings as { key: string; value: string }[];
    const breaks = Number(rows.find((r) => r.key === 'response.blunt.fractureThreshold')?.value);
    expect(breaks).toBeGreaterThan(0);
    expect(HARM_DEFAULTS.COMPOUND_FRACTURE_SEVERITY).toBeGreaterThan(breaks);
  });
});
