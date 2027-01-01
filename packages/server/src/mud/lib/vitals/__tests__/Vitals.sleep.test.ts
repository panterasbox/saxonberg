/**
 * ⭐ Asleep — the third state of consciousness (sleep D1–D3). A body
 * reads `asleep` while an affliction declaring `sleep` is active, LAST
 * before `conscious`, so a deeper state always wins. A sleeper still feels
 * pain, keeps its grip and counts as awake on the operating table; harm
 * wakes it, a poison does not; a species that does not sleep cannot.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Creature } from '../../creature/Creature';
import Species from '../../species/Species';
import Fauna from '../../species/Fauna';
import BodyPlan from '../../../platform/idea/species/BodyPlan';
import Condition from '../../../platform/idea/Condition';
import { StuffApi } from '../../../api/stuff';
import { TemplatePaths } from '../../paths';
import { Quantity } from '../../quantity';
import { Postures } from '../../slot/Postured';
import { makeStuff, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { standMaterials, TEST_TISSUES } from '../../material/__tests__/materials';
import { setFlatParts } from '../../species/__tests__/flat-body';
import { NamedMixin } from '../../description/Named';
import { SensorMixin } from '../../message/Sensor';
import type { MessageFrame } from '@saxonberg/types';
import { vi } from 'vitest';
import { MessageApi } from '../../../api/message';
import { PerceptionApi } from '../../../api/perception';
import { ContainmentApi } from '../../../api/containment';
import { ContainableMixin } from '../../spatial/Containable';
import { Idea } from '../../stuff/Idea';
import Location from '../../place/Location';
import CartesianZone from '../../../platform/idea/zone/CartesianZone';
import { seedKernelContentStore } from '../../security/__tests__/test-setup';
import { installV1QuantityTagTables } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { buildAllModalities } from '../../perception/modalities/__tests__/test-helpers';
import { VOCAL_DB } from '../../message/Vocal';
import requiresAwake from '../../command/validators/requiresAwake';
import requiresConscious from '../../command/validators/requiresConscious';
import { MixinApi } from '../../../api/mixin';

const KNOCKOUT = '/platform/idea/Condition/test/sleep-knockout';
const VENOM = '/platform/idea/Condition/test/sleep-venom';

function seedRow(path: string, signature: unknown[]): void {
  if (StuffApi.findByTemplatePath(path)) return;
  const c = makeStuff(() => new Condition());
  c.setSignature(signature as never);
  stampTemplatePathForTest(c, path);
}

/** A body with a name and senses (the Avatar's Named + Sensor), for the
 * name that wakes and the room it no longer hears. */
class NamedCreature extends SensorMixin(NamedMixin(Creature)) {
  public got: MessageFrame[] = [];
  protected override handleMessage(f: MessageFrame): void {
    this.got.push(f);
  }
}

let seq = 0;
function person(opts: { sleeps?: boolean; named?: boolean; depth?: 'light' | 'deep' } = {}): Creature {
  const id = seq++;
  const plan = makeStuff(() => new BodyPlan());
  plan.setName('sleep-person');
  setFlatParts(plan, [
    { key: 'body.torso', parent: null, tissues: [] },
    { key: 'body.head', parent: 'body.torso', tissues: [] },
    { key: 'body.arm.left', parent: 'body.torso', tissues: [] },
    { key: 'body.arm.left.hand', parent: 'body.arm.left', serves: ['manipulation'], tissues: [] },
  ]);
  stampTemplatePathForTest(plan, `/nature/idea/species/BodyPlan/sleep-${id}`);
  // A kind that does not sleep composes no `Sleep` (species W1): the base.
  const species = makeStuff(() => (opts.sleeps === false ? new Species() : new Fauna()));
  species.setBodyPlan(plan);
  if (opts.depth && MixinApi.hasSleep(species)) species.setSleepDepth(opts.depth);
  stampTemplatePathForTest(species, `/nature/idea/species/test/sleep-${id}`);
  const c = makeStuff(() => (opts.named ? new NamedCreature() : new Creature()));
  c.setSpecies(species);
  return c;
}

function lieDown(c: Creature): void {
  c.setPosture(Postures.Lie);
}

describe('asleep — a state of consciousness', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    standMaterials(TEST_TISSUES);
    seedRow(TemplatePaths.dormancyAsleep, [{ kind: 'sleep' }]);
    seedRow(KNOCKOUT, [{ kind: 'sedation', atStage: 0 }]);
    seedRow(VENOM, [{ kind: 'pain', perSeverity: 0.5, character: 'a burning ache' }]);
    seedRow('/platform/idea/Condition/circulation/hypovolemic-shock', []);
  });
  afterEach(() => StuffApi.clearAll());

  it('lying down, sleep reads asleep; wake reads conscious again', () => {
    const c = person();
    lieDown(c);
    expect(c.fallAsleep()).toEqual({ ok: true });
    expect(c.getConsciousness()).toBe('asleep');
    expect(c.wake('self')).toEqual({ ok: true });
    expect(c.getConsciousness()).toBe('conscious');
  });

  it('sitting is allowed; standing and mounted are refused', () => {
    const c = person();
    expect(c.fallAsleep()).toMatchObject({ ok: false, reason: 'sleep-standing' });
    c.setPosture(Postures.Mounted);
    expect(c.fallAsleep()).toMatchObject({ ok: false, reason: 'sleep-standing' });
    c.setPosture(Postures.Sit);
    expect(c.fallAsleep().ok).toBe(true);
  });

  it('refuses a second sleep, and a wake of the awake', () => {
    const c = person();
    expect(c.wake('self')).toMatchObject({ ok: false, reason: 'not-asleep', facts: { self: 'yes' } });
    lieDown(c);
    c.fallAsleep();
    expect(c.fallAsleep()).toMatchObject({ ok: false, reason: 'asleep' });
  });

  it('a body that does not sleep cannot', () => {
    const c = person({ sleeps: false });
    lieDown(c);
    expect(c.doesSleep()).toBe(false);
    expect(c.fallAsleep()).toMatchObject({ ok: false, reason: 'does-not-sleep' });
    expect(c.getConsciousness()).toBe('conscious');
  });

  it('only a living body sleeps: a shade whose species row is cold has no night', () => {
    // Found by the organism-sleep drive: the undead read `exhausted`
    // because an unread species defaulted to sleeping.
    const c = makeStuff(() => new Creature());
    c.setLifecycleState('undead');
    expect(c.getSpecies()).toBeNull();
    expect(c.doesSleep()).toBe(false);
    expect(c.sleepinessBand()).toBe('none');
  });

  it('awake and weary or worse shows on look; drowsy does not; yourself, nothing (requirements step 13)', () => {
    const c = person();
    const eye = person();
    const set = (pct: number): void => {
      const r = c.reserves['sleep']!;
      c.adjustReserve('sleep', Quantity.of(pct - (r.currentValue / r.capacityValue) * 100, '%'));
    };
    set(5);
    expect(c.getMarkupLong(eye)).toMatch(/They are exhausted\./);
    expect(c.getMarkupLong(c)).not.toMatch(/They are exhausted/);
    set(30);
    expect(c.getMarkupLong(eye)).toMatch(/They are weary\./);
    set(60);
    expect(c.getMarkupLong(eye)).not.toMatch(/They are (drowsy|weary|exhausted)/);
  });

  it('the answer is the deepest true state: sedation and blood loss read under asleep', () => {
    const c = person();
    lieDown(c);
    c.fallAsleep();
    c.afflict({ kind: 'affliction', templatePath: KNOCKOUT, stage: 0, elapsed: 0 });
    expect(c.getConsciousness()).toBe('unconscious');
    const k = c.getConditions().find((x) => x.kind === 'affliction' && x.templatePath === KNOCKOUT)!;
    c.relieve(k);
    expect(c.getConsciousness()).toBe('asleep');
    const band = c.getVitalBand('bloodVolume');
    c.setVitalSign('bloodVolume', Quantity.of(band.baseline * 0.5, 'L'));
    expect(c.getConsciousness()).toBe('unconscious');
  });

  it('harm wakes a sleeper; a poison does not', () => {
    const c = person();
    lieDown(c);
    c.fallAsleep();
    c.afflict({ kind: 'affliction', templatePath: VENOM, stage: 0, elapsed: 0 });
    expect(c.getConsciousness()).toBe('asleep');
    c.afflict({ kind: 'trauma', type: 'contusion', site: 'body.arm.left', severity: 1 });
    expect(c.getConsciousness()).toBe('conscious');
  });

  it('a sleeper still feels pain', () => {
    const c = person();
    lieDown(c);
    c.afflict({ kind: 'trauma', type: 'laceration', site: 'body.arm.left', severity: 1.5 });
    const awake = c.feltPain().band;
    c.fallAsleep();
    expect(awake).not.toBe('none');
    expect(c.feltPain().band).toBe(awake);
  });

  it('the asleep record round-trips with the conditions', () => {
    const c = person();
    lieDown(c);
    c.fallAsleep();
    const saved = JSON.parse(JSON.stringify(c.getConditions()));
    const d = person();
    d.setConditions(saved);
    expect(d.getConsciousness()).toBe('asleep');
  });
});


function said(text: string, db: number, extra: Partial<MessageFrame> = {}): MessageFrame {
  return {
    id: `f-${seq++}`,
    topic: 'speech.vocal',
    body: text,
    payload: { text },
    meta: { timestamp: 0, modality: 'hearing', acousticDb: db } as MessageFrame['meta'],
    ...extra,
  } as MessageFrame;
}

describe("asleep — a sleeper's senses, and the body taken (sleep D4, D5)", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    standMaterials(TEST_TISSUES);
    seedRow(TemplatePaths.dormancyAsleep, [{ kind: 'sleep' }]);
  });
  afterEach(() => StuffApi.clearAll());

  function sleeper(): { c: NamedCreature; got: MessageFrame[] } {
    const c = person({ named: true }) as NamedCreature;
    c.setName('ada');
    lieDown(c);
    c.fallAsleep();
    c.got.length = 0;
    return { c, got: c.got };
  }

  it('the room is dropped: an unrelated say, an emote, a broadcast', () => {
    const { c, got } = sleeper();
    c.onMessage(said('the kettle is on', 60));
    c.onMessage({ id: 'e', topic: 'act.emote', body: 'Bo waves.', meta: { timestamp: 0 } } as MessageFrame);
    c.onMessage({ id: 'b', topic: 'session.notice', body: 'The world restarts soon.', meta: { timestamp: 0 } } as MessageFrame);
    expect(got).toEqual([]);
    expect(c.getConsciousness()).toBe('asleep');
  });

  it("a self cue passes; a DM over the aether passes", () => {
    const { c, got } = sleeper();
    c.onMessage({ id: 's', topic: 'self.body', body: 'You are weary.', tags: ['audience:actor'], meta: { timestamp: 0 } } as MessageFrame);
    c.onMessage({ id: 'd', topic: 'speech.comms', body: 'hi', meta: { timestamp: 0, modality: 'verbal-esp' } } as MessageFrame);
    expect(got.map((f) => f.id)).toEqual(['s', 'd']);
    expect(c.getConsciousness()).toBe('asleep');
  });

  it('a line of their log passes, and wakes nobody', () => {
    const { c, got } = sleeper();
    c.onMessage({ id: 'l', topic: 'shell.diagnostic', body: 'now', tags: ['level:fatal', 'log:line'], meta: { timestamp: 0 } } as MessageFrame);
    expect(got.map((f) => f.id)).toEqual(['l']);
    expect(c.getConsciousness()).toBe('asleep');
  });

  it('your name said aloud wakes you; whispered, or inside another word, it does not', () => {
    const { c, got } = sleeper();
    c.onMessage(said('psst, ada', 30));
    c.onMessage(said('the adage holds', 60));
    expect(c.getConsciousness()).toBe('asleep');
    expect(got).toEqual([]);
    c.onMessage(said('Ada, wake up', 60));
    expect(c.getConsciousness()).toBe('conscious');
    expect(got.some((f) => f.body === 'Ada, wake up')).toBe(true);
  });

  it('your name in a language you do not know carries no words: it does not wake you, a shout still does (culture-language D4)', () => {
    const { c, got } = sleeper();
    const unheard = (db: number): MessageFrame => {
      const f = said('', db);
      f.body = 'Tolla Ninthall says something in the hold tongue.';
      f.payload = { speaker: { stuffId: 'x' } };
      f.meta.language = '/culture/ninefold-hold/languages/hold-tongue';
      return f;
    };
    c.onMessage(unheard(60));
    expect(c.getConsciousness()).toBe('asleep');
    expect(got).toEqual([]);
    c.onMessage(unheard(90));
    expect(c.getConsciousness()).toBe('conscious');
  });

  it('requiresAwake refuses a sleeper only; requiresConscious words the asleep case', () => {
    const awake = person();
    expect(requiresAwake({ commandGiver: awake } as never)).toBeUndefined();
    const { c } = sleeper();
    expect(requiresAwake({ commandGiver: c } as never)).toBe('You are asleep.');
    expect(requiresConscious({ commandGiver: c } as never)).toBe('You are asleep.');
  });

  it('a sleeper cannot shake another awake', () => {
    const { c: a } = sleeper();
    const { c: b } = sleeper();
    expect(b.wake('shaken', a)).toMatchObject({ ok: false, reason: 'shaker-asleep' });
    expect(b.getConsciousness()).toBe('asleep');
  });
});

describe('what wakes a sleeper, by its kind (organism-sleep D9, D10)', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    standMaterials(TEST_TISSUES);
    seedRow(TemplatePaths.dormancyAsleep, [{ kind: 'sleep' }]);
  });
  afterEach(() => StuffApi.clearAll());

  function sleeper(depth: 'light' | 'deep', name = 'moss'): NamedCreature {
    const c = person({ named: true, depth }) as NamedCreature;
    c.setName(name);
    lieDown(c);
    c.fallAsleep();
    c.got.length = 0;
    return c;
  }
  const arrival = (pace?: string): MessageFrame =>
    ({ id: 'a', topic: 'act.move', body: 'Bo arrives.', meta: { timestamp: 0, ...(pace ? { pace } : {}) } }) as MessageFrame;

  it('a light sleeper wakes to a walk and a run, not to a sneak or a teleport', () => {
    for (const pace of ['walk', 'run']) {
      const c = sleeper('light');
      c.onMessage(arrival(pace));
      expect(c.getConsciousness()).toBe('conscious');
      expect(c.got.some((f) => f.id === 'a')).toBe(true);
    }
    for (const pace of ['sneak', undefined]) {
      const c = sleeper('light');
      c.onMessage(arrival(pace));
      expect(c.getConsciousness()).toBe('asleep');
      expect(c.got).toEqual([]);
    }
  });

  it('a deep sleeper (a person) is unchanged by footsteps', () => {
    for (const pace of ['walk', 'run', 'sneak', undefined]) {
      const c = sleeper('deep');
      c.onMessage(arrival(pace));
      expect(c.getConsciousness()).toBe('asleep');
    }
  });

  it('a shout wakes both; a say does not', () => {
    for (const depth of ['light', 'deep'] as const) {
      const c = sleeper(depth);
      c.onMessage(said('the kettle is on', 60));
      expect(c.getConsciousness()).toBe('asleep');
      c.onMessage(said('FIRE', 90));
      expect(c.getConsciousness()).toBe('conscious');
    }
  });

  it('a named kept animal wakes to its name', () => {
    const c = sleeper('light', 'moss');
    c.onMessage(said('here, Moss', 60));
    expect(c.getConsciousness()).toBe('conscious');
  });

  it('a sleeper on no floor reads asleep; awake reads nothing', () => {
    const c = sleeper('deep');
    expect(c.sleepWhere()).toBe('asleep');
    c.wake('self');
    expect(c.sleepWhere()).toBeNull();
  });
});

describe('⭐ a sound wakes by the level that REACHED the sleeper (organism-sleep finalize)', () => {
  class Voice extends ContainableMixin(Idea) {}
  beforeEach(() => {
    seedKernelContentStore();
    installV1QuantityMarshallers();
    installV1QuantityTagTables();
    buildAllModalities();
    standMaterials(TEST_TISSUES);
    seedRow(TemplatePaths.dormancyAsleep, [{ kind: 'sleep' }]);
    vi.spyOn(PerceptionApi, 'canPerceive').mockReturnValue(true);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  async function twoRooms(): Promise<{ here: Location; next: Location }> {
    const zone = makeStuff(() => new CartesianZone());
    zone.setCellSize(1);
    const here = makeStuff(() => new Location());
    zone.addLocation(here, 0, 0, 0);
    const next = makeStuff(() => new Location());
    zone.addLocation(next, 0, 1, 0);
    await here.addBidirectionalExit(next, 'north');
    return { here, next };
  }
  function sleeperIn(room: Location, name: string): NamedCreature {
    const c = person({ named: true, depth: 'deep' }) as NamedCreature;
    c.setName(name);
    ContainmentApi.move(c, room);
    lieDown(c);
    c.fallAsleep();
    c.got.length = 0;
    return c;
  }
  function voiceIn(room: Location): Voice {
    const v = makeStuff(() => new Voice());
    ContainmentApi.move(v, room);
    return v;
  }
  function call(voice: Voice, text: string, db: number): void {
    MessageApi.scene(voice)
      .topic('speech.vocal')
      .modality('hearing')
      .meta({ acousticDb: db })
      .payload({ text })
      .toAudible(text, { descriptor: 'a voice' })
      .send();
  }

  it('a shout in the same room wakes a sleeper', async () => {
    const { here } = await twoRooms();
    const ada = sleeperIn(here, 'ada');
    call(voiceIn(here), 'FIRE', VOCAL_DB.shout);
    expect(ada.getConsciousness()).toBe('conscious');
  });

  it('a shout heard faint from the next room does not', async () => {
    const { here, next } = await twoRooms();
    const bo = sleeperIn(next, 'bo');
    call(voiceIn(here), 'FIRE', VOCAL_DB.shout);
    expect(bo.getConsciousness()).toBe('asleep');
  });

  it('a name said at speaking level in the same room still wakes; said so from the next room, it does not', async () => {
    const { here, next } = await twoRooms();
    const ada = sleeperIn(here, 'ada');
    const far = sleeperIn(next, 'cy');
    call(voiceIn(here), 'Ada, wake up', VOCAL_DB.say);
    expect(ada.getConsciousness()).toBe('conscious');
    call(voiceIn(here), 'Cy, wake up', VOCAL_DB.say);
    expect(far.getConsciousness()).toBe('asleep');
  });
});
