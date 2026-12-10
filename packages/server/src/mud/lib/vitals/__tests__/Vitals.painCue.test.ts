/**
 * ⭐⭐ The pain notice (pain D8) — the body TELLS you, by the breath rules:
 * the first read seeds silently; a band worse than any since recovery names
 * the worst hurt's place once; relief taking hold says *dulled* once;
 * the undulled pain reaching none says *eased* once and resets the mark;
 * relief wearing off climbs back silently. And the alarm: NOW on an unnoted
 * change, every `PAIN_REREAD_SEC` while hurt or medicated, nothing when well.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Creature } from '../../creature/Creature';
import { HasInteractiveMixin } from '../../connection/HasInteractive';
import { SensorMixin } from '../../message/Sensor';
import Species from '../../../platform/idea/species/Species';
import BodyPlan from '../../../platform/idea/species/BodyPlan';
import Condition, { HARM_DEFAULTS } from '../../../platform/idea/Condition';
import type { Trauma, TraumaType } from '../../../platform/idea/Condition';
import { StuffApi } from '../../../api/stuff';
import { MessageApi } from '../../../api/message';
import { ScheduleApi } from '../../../api/schedule';
import { SubscriptionApi } from '../../../api/subscription';
import { WorldClockApi } from '../../../api/worldclock';
import '../../../platform/idea/registry/WorldClockRegistry';
import { makeStuff, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { standMaterials, TEST_TISSUES } from '../../material/__tests__/materials';
import { setFlatParts } from '../../species/__tests__/flat-body';

/** A played body hears its cues: interactive AND a sensor, as an Avatar is. */
class PlayerBody extends SensorMixin(HasInteractiveMixin(Creature)) {
  static _mixinName = 'PainCuePlayerBody';
}

const TEA = '/platform/idea/Condition/test/cue-tea';
const KNOCKOUT = '/platform/idea/Condition/test/cue-knockout';

let lines: string[] = [];
let pokes = 0;
let booked: number[] = [];

function seedRow(path: string, signature: unknown[]): void {
  if (StuffApi.findByTemplatePath(path)) return;
  const c = makeStuff(() => new Condition());
  c.setSignature(signature as never);
  stampTemplatePathForTest(c, path);
}

let seq = 0;
function body<T extends Creature>(make: () => T): T {
  const id = seq++;
  const plan = makeStuff(() => new BodyPlan());
  plan.setName('cue-person');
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
    { key: 'body.leg.left', parent: 'body.torso', tissues: [] },
    { key: 'body.leg.left.foot', parent: 'body.leg.left', tissues: [] },
  ]);
  stampTemplatePathForTest(plan, `/stuff/idea/species/BodyPlan/cue-${id}`);
  const species = makeStuff(() => new Species());
  species.setBodyPlan(plan);
  stampTemplatePathForTest(species, `/stuff/idea/species/test/cue-${id}`);
  const c = makeStuff(make);
  c.setSpecies(species);
  return c;
}
const player = (): PlayerBody => body(() => new PlayerBody());

function wound(type: TraumaType, site: string, severity: number): Trauma {
  return { kind: 'trauma', type, site, severity };
}
/** A reconcile, as any real read drives one. */
const read = (c: Creature): void => void c.getConditions();
const dose = (c: Creature, path: string): void =>
  void c.afflict({ kind: 'affliction', templatePath: path, stage: 1, elapsed: 0 });
const drop = (c: Creature, path: string): void => {
  const rec = c.getConditions().find((x) => x.kind === 'affliction' && x.templatePath === path);
  if (rec) c.relieve(rec);
};

describe('the pain notice', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    standMaterials(TEST_TISSUES);
    seedRow(TEA, [{ kind: 'analgesia', relief: 0.6 }]);
    seedRow(KNOCKOUT, [{ kind: 'sedation', atStage: 1 }]);
    lines = [];
    pokes = 0;
    booked = [];
    vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
      const b: Record<string, unknown> = {};
      b.topic = () => b;
      b.toSelf = (m: unknown) => {
        lines.push(String(m));
        return b;
      };
      b.send = () => {};
      return b as never;
    });
    vi.spyOn(SubscriptionApi, 'poke').mockImplementation(() => {
      pokes++;
    });
    vi.spyOn(ScheduleApi, 'schedule').mockImplementation((ms: number) => {
      booked.push(ms);
      return {} as never;
    });
    vi.spyOn(ScheduleApi, 'cancel').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
    StuffApi.clearAll();
  });

  it('⭐ a crossing speaks once, naming the place', () => {
    const c = player();
    read(c); // the first read seeds silently
    c.afflict(wound('laceration', 'body.leg.left.foot', 1.5));
    read(c);
    expect(lines).toEqual(['Your left foot is hurting.']);
    read(c);
    expect(lines).toHaveLength(1);
  });

  it("a body's FIRST wound speaks — the seed is taken before the change", () => {
    const c = player();
    c.afflict(wound('laceration', 'body.leg.left.foot', 1.5));
    read(c);
    expect(lines).toEqual(['Your left foot is hurting.']);
  });

  it('a restored body that already hurts is silent on its first read', () => {
    const c = player();
    // As the applier restores it: the record is simply there.
    (c as unknown as { conditions: Trauma[] }).conditions.push(wound('laceration', 'body.leg.left.foot', 1.5));
    read(c);
    expect(lines).toEqual([]);
  });

  it('a second wound in the same band is silent; deeper speaks; interior is deep', () => {
    const c = player();
    read(c);
    c.afflict(wound('laceration', 'body.leg.left.foot', 1.5));
    read(c);
    c.afflict(wound('contusion', 'body.leg.left', 0.5));
    read(c);
    expect(lines).toHaveLength(1);
    c.afflict(wound('rupture', 'body.torso.liver', 2));
    read(c);
    expect(lines[1]).toBe('Something deep in your torso is agony.');
  });

  it('⭐ relief taking hold says dulled once; wearing off climbs back silently', () => {
    const c = player();
    read(c);
    c.afflict(wound('laceration', 'body.leg.left.foot', 1.5)); // hurting
    read(c);
    dose(c, TEA);
    read(c);
    expect(lines).toEqual(['Your left foot is hurting.', 'The pain is dulled.']);
    drop(c, TEA);
    read(c);
    expect(lines).toHaveLength(2); // hurting again, but no deeper than before
  });

  it('⭐ recovery says eased once and resets the mark', () => {
    const c = player();
    read(c);
    const w = wound('laceration', 'body.leg.left.foot', 1.5);
    c.afflict(w);
    read(c);
    c.relieve(c.getConditions().find((x) => x.kind === 'trauma')!);
    read(c);
    expect(lines).toEqual(['Your left foot is hurting.', 'The pain has eased.']);
    read(c);
    expect(lines).toHaveLength(2);
    c.afflict(wound('laceration', 'body.leg.left.foot', 1.5));
    read(c);
    expect(lines[2]).toBe('Your left foot is hurting.');
  });

  it('an unconscious body is told nothing', () => {
    const c = player();
    read(c);
    dose(c, KNOCKOUT);
    c.afflict(wound('fracture', 'body.leg.left', 1.4));
    read(c);
    expect(lines).toEqual([]);
  });

  it('a body nobody plays hears nothing and books nothing', () => {
    const npc = body(() => new Creature());
    read(npc);
    npc.afflict(wound('laceration', 'body.leg.left.foot', 1.5));
    read(npc);
    expect(lines).toEqual([]);
    expect(booked).toEqual([]);
  });

  it('⭐ the alarm — NOW on an unnoted change, a re-read while hurt, nothing when well', () => {
    WorldClockApi._setNowProviderForTesting(() => (10_000 * 1000) / WorldClockApi.getScale());
    const c = player();
    read(c);
    expect(c.nextInterestingAt()).toBeNull();
    c.afflict(wound('laceration', 'body.leg.left.foot', 1.5));
    const now = WorldClockApi.getNow().rawValue();
    expect(c.nextInterestingAt()).toBe(now);
    read(c);
    expect(c.nextInterestingAt()).toBe(now + HARM_DEFAULTS.PAIN_REREAD_SEC);
    c.relieve(c.getConditions().find((x) => x.kind === 'trauma')!);
    read(c);
    expect(c.nextInterestingAt()).toBeNull();
  });
});
