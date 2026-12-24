/**
 * ⭐⭐ Telling (species W6, D15; G8, G9; the 2026-12-17 ruling): `point
 * <creature>` (`AcquaintanceMixin.pointOut`) says aloud what the TELLER believes it
 * is — its name if it has one, its kind at the teller's rung — and every
 * person who perceives the teller holds a `told` record sourced to them,
 * true or not. Telling teaches the name, not natural history. `introduce`
 * is for people (`introduceOther`) and refuses an animal. A label replaces
 * a plant's name for everyone.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { BeliefStoreMixin, IDENTIFICATION, RECOGNITION } from '../../../../lib/belief/BeliefStore';
import { PerceptionMixin } from '../../../../lib/perception/Perception';
import { SensorMixin } from '../../../../lib/message/Sensor';
import { ContainableMixin } from '../../../../lib/spatial/Containable';
import { ContainerMixin } from '../../../../lib/spatial/Container';
import { NamedMixin } from '../../../../lib/description/Named';
import { VisibleMixin } from '../../../../lib/description/Visible';
import { PerceptibleMixin } from '../../../../lib/description/Perceptible';
import { LabelledMixin } from '../../../../lib/description/Labelled';
import { OrganismMixin } from '../../../../lib/species/Organism';
import { AdvancementMixin } from '../../../../lib/advancement/Advancement';
import { AcquaintanceMixin } from '../../../../lib/social/Acquaintance';
import { Agent } from '../../../../lib/stuff/Agent';
import { Idea } from '../../../../lib/stuff/Idea';
import { Stuff } from '../../../../lib/stuff/Stuff';
import Thing from '../../../thing/Thing';
import { ContainmentApi } from '../../../../api/containment';
import { DocumentApi } from '../../../../api/document';
import { MixinApi } from '../../../../api/mixin';
import { StuffApi } from '../../../../api/stuff';
import { VisionModality } from '../../modalities/VisionModality';
import Clade from '../../species/Clade';
import AnimalKind from '../../species/Animal';
import PlantKind from '../../species/Plant';
import { asModule, makeStuff, makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import { DiagnosticApi } from '../../../../api/diagnostics';
import { buildModality } from '../../../../lib/perception/modalities/__tests__/test-helpers';
import { installV1QuantityTagTables } from '../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import type { CompetenceBandName } from '../../../../lib/advancement/CompetenceBand';
import type { MessageFrame } from '@saxonberg/types';

const SP = '/stuff/idea/species';
const P = {
  animalia: `${SP}/animalia`,
  plantae: `${SP}/plantae`,
  mammalia: `${SP}/animalia/chordata/mammalia`,
  carnivora: `${SP}/animalia/chordata/mammalia/carnivora`,
  procyonidae: `${SP}/animalia/chordata/mammalia/carnivora/procyonidae`,
  lambret: `${SP}/lambret`,
  rose: `${SP}/rose`,
};

/** A person in the room: perceives, remembers, speaks for themself, hears lines. */
class Person extends AcquaintanceMixin(
  AdvancementMixin(BeliefStoreMixin(PerceptionMixin(SensorMixin(ContainableMixin(NamedMixin(Idea)))))),
) {
  public frames: MessageFrame[] = [];
  protected override handleMessage(frame: MessageFrame): void {
    this.frames.push(frame);
  }
}

/** An animal that perceives and remembers — it hears a point, and learns nothing. */
class Listening extends BeliefStoreMixin(PerceptionMixin(SensorMixin(OrganismMixin(ContainableMixin(Agent))))) {}

/** A living body that is nobody — an animal. */
class Creature extends PerceptibleMixin(VisibleMixin(OrganismMixin(NamedMixin(ContainableMixin(Agent))))) {}

/** A plant standing in the room — a Thing, so it takes a label. */
class Bush extends LabelledMixin(PerceptibleMixin(VisibleMixin(OrganismMixin(ContainableMixin(Agent))))) {}

class Room extends ContainerMixin(Idea) {}

const BANDS = new Map<Stuff, CompetenceBandName>();
let n = 0;
let lambret: AnimalKind;
let rose: PlantKind;

function rung(path: string, rank: string, parent: string | null, folkName = '', marks: object[] = []): void {
  makeStuffAtPath(() => {
    const c = new Clade();
    c.setRank(rank as never);
    c.setParent(parent);
    c.setFolkName(folkName);
    c.setMarks(marks as never);
    return c;
  }, path);
}

function person(name: string, band: CompetenceBandName = 'untrained'): Person {
  const p = makeStuffAtPath(() => new Person(), `/v/person-${n++}`);
  p.setName(name);
  BANDS.set(p, band);
  return p;
}

function text(p: Person): string[] {
  return p.frames.map((f) => String(f.body).replace(/<[^>]+>/g, ''));
}

beforeAll(async () => {
  vi.spyOn(DocumentApi, 'read').mockResolvedValue({ getData: () => ({ knows: [P.mammalia, P.procyonidae] }) } as never);
  await Stuff._recognitionFace()!.warmRungRead();
});

beforeEach(() => {
  StuffApi.clearAll();
  installV1QuantityTagTables();
  buildModality('vision');
  vi.spyOn(VisionModality.prototype, 'canSee').mockReturnValue(true);
  vi.spyOn(Person.prototype, 'competenceBandCached').mockImplementation(function (this: Person) {
    return BANDS.get(this) ?? 'untrained';
  });
  rung(P.animalia, 'kingdom', null, 'an animal');
  rung(`${SP}/animalia/chordata`, 'phylum', P.animalia);
  rung(P.mammalia, 'class', `${SP}/animalia/chordata`, 'a mammal', [{ key: 'fur', words: 'a coat of fur', detail: 'detail' }]);
  rung(P.carnivora, 'order', P.mammalia);
  rung(P.procyonidae, 'family', P.carnivora, 'something like a cat', [
    { key: 'ringed-tail', words: 'a long tail ringed in bands', detail: 'detail' },
  ]);
  rung(P.plantae, 'kingdom', null);
  lambret = makeStuffAtPath(() => {
    const s = new AnimalKind();
    s.setCommonNames(['lambret']);
    s.setClade(P.procyonidae);
    s.setAdultMass(3);
    s.setSexDeterminationSystem('xy');
    s.setMarks([
      { key: 'masked-face', words: 'a pale mask about the eyes', detail: 'detail', skill: 'novice' },
      { key: 'glowing-rings', words: 'a tail ringed in faintly glowing bands', detail: 'detail', skill: 'novice' },
    ] as never);
    return s;
  }, P.lambret);
  rose = makeStuffAtPath(() => {
    const s = new PlantKind();
    s.setCommonNames(['rose']);
    s.setClade(P.plantae);
    return s;
  }, P.rose);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
  for (const s of [...BANDS.keys()]) BANDS.delete(s);
});

/** The bar: a room, a teller, a bystander, and the subject. */
function bar<T extends Stuff>(subject: T, tellerBand: CompetenceBandName = 'novice') {
  const room = makeStuff(() => new Room());
  const bobalu = person('Bobalu', tellerBand);
  const iffy = person('Iffy');
  ContainmentApi.move(bobalu, room);
  ContainmentApi.move(iffy, room);
  ContainmentApi.move(subject as never, room);
  return { room, bobalu, iffy };
}

function creature(name = '', sex: string | null = null): Creature {
  const c = makeStuffAtPath(() => new Creature(), `/obj/lambret-${n++}`);
  c.setSpecies(lambret);
  c.setPrimaryKeyword('cat');
  if (name) c.setName(name);
  if (sex) c.setSex(sex);
  return c;
}

describe('telling a creature (G8)', () => {
  it('⭐ a named animal: *That\'s Pilot — he\'s a lambret.* — and a told record for the listener', () => {
    const pilot = creature('Pilot', 'male');
    const { bobalu, iffy } = bar(pilot);
    expect(pilot.describeFor(iffy)).toBe('Pilot, something like a cat');

    expect(bobalu.pointOut(pilot)).toEqual({ ok: true, facts: undefined });

    expect(text(bobalu).join('\n')).toContain('You point to the cat. "That\'s Pilot — he\'s a lambret."');
    expect(text(iffy).join('\n')).toContain('Bobalu points to the cat. "That\'s Pilot — he\'s a lambret."');
    const record = iffy.recall(RECOGNITION, pilot.getIdentityPath()!);
    expect(record?.knownAs).toBe('Pilot');
    expect(record?.payload).toMatchObject({ learned: 'told', toldBy: bobalu.getIdentityPath(), believedKind: P.lambret });
    expect(pilot.describeFor(iffy)).toBe('Pilot, a lambret');
  });

  it('an unnamed creature: *That\'s a lambret.*', () => {
    const beast = creature();
    const { bobalu, iffy } = bar(beast);
    bobalu.pointOut(beast);
    expect(text(iffy).join('\n')).toContain('Bobalu points to the cat. "That\'s a lambret."');
    expect(beast.describeFor(iffy)).toBe('a lambret');
  });

  it('a teller who reads only the rung says so: *That\'s something like a cat.*', () => {
    const beast = creature();
    const { bobalu } = bar(beast, 'untrained');
    bobalu.pointOut(beast);
    expect(text(bobalu).join('\n')).toContain('"That\'s something like a cat."');
  });

  it('telling teaches the name, not natural history — no encounter, no exercise', () => {
    const beast = creature();
    const { bobalu, iffy } = bar(beast);
    const exercise = vi.spyOn(iffy, 'recordExercise');
    bobalu.pointOut(beast);
    expect(iffy.recall(IDENTIFICATION, P.lambret)).toBeNull();
    expect(exercise).not.toHaveBeenCalled();
  });

  it('a wrong name travels as a wrong name — the listener believes the teller', () => {
    const beast = creature();
    const { bobalu, iffy } = bar(beast);
    vi.spyOn(beast, 'rungFor').mockReturnValue({
      node: `${SP}/ringtail`, folkName: 'a ringtail', phrase: { render: () => 'a ringtail' } as never,
      marks: [], how: 'familiar', mistaken: true,
    });
    bobalu.pointOut(beast);
    expect(iffy.recall(RECOGNITION, beast.getIdentityPath()!)?.payload.believedKind).toBe(`${SP}/ringtail`);
  });

  it('⭐ a told record survives a restart (read back)', () => {
    const pilot = creature('Pilot', 'male');
    const { bobalu, iffy } = bar(pilot);
    bobalu.pointOut(pilot);
    const saved = iffy.learnedBeliefs().filter((r) => r.realm === RECOGNITION);
    expect(saved).toHaveLength(1);
    const after = person('Iffy');
    for (const r of saved) after.loadBelief(JSON.parse(JSON.stringify(r)));
    expect(after.recall(RECOGNITION, pilot.getIdentityPath()!)?.payload).toMatchObject({
      learned: 'told',
      toldBy: bobalu.getIdentityPath(),
      believedKind: P.lambret,
    });
    expect(pilot.describeFor(after)).toBe('Pilot, a lambret');
  });
});

describe('telling a plant, and marking it (G8, G9)', () => {
  function bush(): Bush {
    const b = makeStuffAtPath(() => new Bush(), `/obj/bush-${n++}`);
    b.setSpecies(rose);
    b.setPrimaryKeyword('bush');
    return b;
  }

  it('⭐ the telling of a plant (the model; `point` binds creatures only): *That\'s a rose.*', () => {
    const b = bush();
    const { bobalu, iffy } = bar(b);
    expect(bobalu.pointOut(b).ok).toBe(true);
    expect(text(iffy).join('\n')).toContain('Bobalu points to the bush. "That\'s a rose."');
    expect(iffy.recall(RECOGNITION, b.getIdentityPath()!)?.payload).toMatchObject({ learned: 'told', believedKind: P.rose });
  });

  it('⭐ a label REPLACES a plant\'s name, for everyone', () => {
    const b = bush();
    const { iffy } = bar(b);
    b.setLabel('rose');
    expect(b.describeFor(iffy)).toBe('rose');
    expect(b.describeFor(person('Someone else'))).toBe('rose');
  });

  it('⭐ F2 — every Thing takes a label', () => {
    const wall = makeStuff(() => new Thing());
    expect(MixinApi.isLabelled(wall)).toBe(true);
  });
});

describe('two verbs, one sink (the 2026-12-17 ruling)', () => {
  it('⭐ an animal that hears a point learns nothing; a person does', () => {
    const pilot = creature('Pilot', 'male');
    const { room, bobalu, iffy } = bar(pilot);
    const dog = makeStuffAtPath(() => new Listening(), `/obj/dog-${n++}`);
    dog.setSpecies(lambret);
    ContainmentApi.move(dog, room);
    expect(bobalu.pointOut(pilot).ok).toBe(true);
    expect(iffy.recall(RECOGNITION, pilot.getIdentityPath()!)?.knownAs).toBe('Pilot');
    expect(dog.recall(RECOGNITION, pilot.getIdentityPath()!)).toBeNull();
  });

  it('⭐ introduce refuses an animal — even one whose name you know', () => {
    const pilot = creature('Pilot', 'male');
    const { bobalu } = bar(pilot);
    expect(bobalu.introduceOther(pilot)).toMatchObject({ ok: false, reason: 'introduce-not-a-person' });
  });

  it('point refuses a person: who someone is, you introduce', () => {
    const stranger = makeStuffAtPath(() => new Person(), '/v/someone');
    stranger.setName('Tolla');
    vi.spyOn(MixinApi, 'isPersona').mockImplementation((s: Stuff) => s === stranger);
    const { bobalu } = bar(stranger);
    const isOrganism = MixinApi.isOrganism.bind(MixinApi);
    vi.spyOn(MixinApi, 'isOrganism').mockImplementation((s: Stuff) => s === stranger || isOrganism(s));
    (stranger as unknown as { isPerson: () => boolean }).isPerson = () => true;
    expect(bobalu.pointOut(stranger)).toMatchObject({ ok: false, reason: 'point-a-person' });
  });
});

describe('nothing to tell', () => {
  it('refuses a person whose name you do not know', () => {
    const stranger = makeStuffAtPath(() => new Person(), '/v/stranger');
    stranger.setName('Tolla');
    vi.spyOn(MixinApi, 'isPersona').mockImplementation((s: Stuff) => s === stranger);
    const { bobalu } = bar(stranger);
    expect(bobalu.introduceOther(stranger)).toMatchObject({ ok: false, reason: 'introduce-not-known' });
  });
});

/**
 * ⭐ A told RUNG teaches (species finalize, audit 6): *that's something like
 * a cat* is a floor under the listener's read, never dropped — and never a
 * ceiling over a read of their own that goes deeper.
 */
describe('a told rung', () => {
  /** `blind` cannot make out detail — the marks every rung here asks. */
  function dim(blind: Stuff): void {
    vi.spyOn(VisionModality.prototype, 'canSee').mockImplementation(
      (viewer: Stuff, _target: Stuff, detail?: string) => !(viewer === blind && detail === 'detail'),
    );
  }

  it('⭐ a listener who read the floor now reads the told rung', () => {
    const beast = creature();
    const { bobalu, iffy } = bar(beast, 'untrained');
    dim(iffy);
    expect(beast.describeFor(iffy)).toBe('some small animal');
    bobalu.pointOut(beast);
    expect(iffy.recall(RECOGNITION, beast.getIdentityPath()!)?.payload.believedKind).toBe(P.procyonidae);
    expect(beast.describeFor(iffy)).toBe('something like a cat');
    expect(beast.rungFor(iffy)?.node).toBe(P.procyonidae);
  });

  it('a listener whose own read goes deeper keeps it', () => {
    const beast = creature();
    const { bobalu } = bar(beast, 'untrained');
    const tolla = person('Tolla', 'novice');
    ContainmentApi.move(tolla, bobalu.getContainer() as never);
    bobalu.pointOut(beast);
    expect(tolla.recall(RECOGNITION, beast.getIdentityPath()!)?.payload.believedKind).toBe(P.procyonidae);
    expect(beast.describeFor(tolla)).toBe('a lambret');
  });
});

/**
 * ⭐ The belief writers are gated (species finalize, audit 4): what a record
 * says beside the name — how it was learned, who told it, what kind — is
 * evidence, and no script may forge it.
 */
describe('the belief writers are gated', () => {
  it('⭐ a script cannot write a told record', () => {
    const pilot = creature('Pilot', 'male');
    const { bobalu, iffy } = bar(pilot);
    expect(() => iffy.learnIdentityOf(pilot, 'Rex', { learned: 'told', toldBy: bobalu, believedKind: P.lambret })).toThrow();
    expect(iffy.recall(RECOGNITION, pilot.getIdentityPath()!)).toBeNull();
  });

  it('⭐ a script cannot tell around for somebody else', () => {
    const pilot = creature('Pilot', 'male');
    const { bobalu } = bar(pilot);
    expect(() =>
      Stuff._recognitionFace()!.tellAround(bobalu, pilot, { name: 'Rex', believedKind: P.lambret }, true),
    ).toThrow();
  });

  it('⭐ a script cannot claim a sighting', () => {
    const beast = creature();
    const { iffy } = bar(beast);
    expect(() => iffy.noteSeen([beast])).toThrow();
    expect(iffy.recall(IDENTIFICATION, P.lambret)).toBeNull();
  });
});

/**
 * ⭐ The realm's known-by-sight list (species finalize, audit 5): a FAILED
 * read is never kept — said once, retried after a short wait — and a write
 * of the list (the kind's service `forget`) reads it again.
 */
describe("the realm's known-by-sight list", () => {
  const LIST = { getData: () => ({ knows: [P.mammalia, P.procyonidae] }) } as never;
  const asStore = <T,>(fn: () => T): T => asModule('/platform/idea/api/DocumentLogic#DocumentLogic', fn);

  it('⭐ a failed read is not kept: said once, retried after the wait, forgotten on a write', async () => {
    const face = Stuff._recognitionFace() as unknown as { forget(): void; warmRungRead(): Promise<void> };
    const beast = creature();
    const { iffy } = bar(beast);
    const said = vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined as never);
    let now = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const read = vi.spyOn(DocumentApi, 'read').mockRejectedValue(new Error('not there yet'));
    asStore(() => face.forget());
    await face.warmRungRead();
    expect(beast.describeFor(iffy)).toBe('some small animal');
    await face.warmRungRead(); // inside the wait: no second read
    expect(read).toHaveBeenCalledTimes(1);
    now += 61_000;
    await face.warmRungRead(); // after it: read again, failing again — said once
    expect(read).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => expect(said).toHaveBeenCalledTimes(1));
    read.mockResolvedValue(LIST);
    now += 61_000;
    await face.warmRungRead();
    expect(beast.describeFor(iffy)).toBe('something like a cat');
    // A write of the list reads it again at once.
    read.mockResolvedValue({ getData: () => ({ knows: [P.mammalia] }) } as never);
    asStore(() => face.forget());
    await face.warmRungRead();
    expect(read).toHaveBeenCalledTimes(4);
    expect(beast.describeFor(iffy)).toBe('a mammal');
    read.mockResolvedValue(LIST);
    asStore(() => face.forget());
    await face.warmRungRead();
  });

  it('only the document store may make it forget', () => {
    const face = Stuff._recognitionFace() as unknown as { forget(): void };
    expect(() => face.forget()).toThrow();
  });
});
