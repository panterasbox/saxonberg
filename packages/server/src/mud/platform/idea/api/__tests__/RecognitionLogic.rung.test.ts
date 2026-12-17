/**
 * ⭐⭐ The rung read (species W5, plan D12–D14; the requirements' transcript).
 *
 * A creature is named to the rung of the living tree the viewer can tell:
 * what it shows (its marks), what the viewer perceives now (the light) and
 * what they know (by sight, by encounters, by the natural-history band a
 * mark asks — or what somebody told them). Five viewers at one table read
 * five different lines; a viewer who knows only the ringtail takes a
 * lambret for one; a told name is a record that survives a restart; three
 * encounters on three different days make a kind familiar.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { BeliefStoreMixin, IDENTIFICATION, RECOGNITION } from '../../../../lib/belief/BeliefStore';
import { PerceptionMixin } from '../../../../lib/perception/Perception';
import { SensorMixin } from '../../../../lib/message/Sensor';
import { ContainableMixin } from '../../../../lib/spatial/Containable';
import { NamedMixin } from '../../../../lib/description/Named';
import { VisibleMixin } from '../../../../lib/description/Visible';
import { PerceptibleMixin } from '../../../../lib/description/Perceptible';
import { OrganismMixin } from '../../../../lib/species/Organism';
import { AdvancementMixin } from '../../../../lib/advancement/Advancement';
import { Agent } from '../../../../lib/stuff/Agent';
import { Idea } from '../../../../lib/stuff/Idea';
import { Stuff } from '../../../../lib/stuff/Stuff';
import { DocumentApi } from '../../../../api/document';
import { StuffApi } from '../../../../api/stuff';
import { WorldClockApi } from '../../../../api/worldclock';
import { VisionModality } from '../../modalities/VisionModality';
import Clade from '../../species/Clade';
import AnimalKind from '../../species/Animal';
import { FieldMark } from '../../../../lib/species/FieldMark';
import { makeStuffAtPath, asModule } from '../../../../lib/security/__tests__/test-setup';
import { buildModality } from '../../../../lib/perception/modalities/__tests__/test-helpers';
import { installV1QuantityTagTables } from '../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import type { CompetenceBandName } from '../../../../lib/advancement/CompetenceBand';

const SP = '/stuff/idea/species';
const P = {
  animalia: `${SP}/animalia`,
  mammalia: `${SP}/animalia/chordata/mammalia`,
  carnivora: `${SP}/animalia/chordata/mammalia/carnivora`,
  procyonidae: `${SP}/animalia/chordata/mammalia/carnivora/procyonidae`,
  felidae: `${SP}/animalia/chordata/mammalia/carnivora/felidae`,
  lambret: `${SP}/lambret`,
  ringtail: `${SP}/ringtail`,
  cat: `${SP}/cat`,
  fish: `${SP}/animalia/chordata/actinopterygii`,
  canidae: `${SP}/animalia/chordata/mammalia/carnivora/canidae`,
  equidae: `${SP}/animalia/chordata/mammalia/perissodactyla/equidae`,
};

/** A viewer: perceives, remembers, and keeps competence. */
class Viewer extends AdvancementMixin(
  BeliefStoreMixin(PerceptionMixin(SensorMixin(ContainableMixin(NamedMixin(Idea))))),
) {}

/** A creature: a living body of a species, no persona — an animal. */
class Creature extends PerceptibleMixin(
  VisibleMixin(OrganismMixin(NamedMixin(ContainableMixin(Agent)))),
) {}

/** The natural-history band each viewer reads (the digest needs Mongo). */
const BANDS = new Map<Stuff, CompetenceBandName>();

function rung(path: string, name: string, rank: string, parent: string | null, folkName = '', marks: object[] = []): Clade {
  return makeStuffAtPath(() => {
    const c = new Clade();
    c.setRank(rank as never);
    c.setParent(parent);
    c.setFolkName(folkName);
    c.setMarks(marks as never);
    return c;
  }, path);
}

function kind(path: string, common: string, clade: string, kg: number, marks: object[] = []): AnimalKind {
  return makeStuffAtPath(() => {
    const s = new AnimalKind();
    s.setCommonNames([common]);
    s.setClade(clade);
    s.setAdultMass(kg);
    s.setMarks(marks as never);
    return s;
  }, path);
}

let n = 0;
function viewer(band: CompetenceBandName = 'untrained'): Viewer {
  const v = makeStuffAtPath(() => new Viewer(), `/v/viewer-${n++}`);
  BANDS.set(v, band);
  return v;
}
function body(path: string, species: AnimalKind, name = ''): Creature {
  const b = makeStuffAtPath(() => new Creature(), `${path}-${n++}`);
  b.setSpecies(species);
  if (name) b.setName(name);
  return b;
}

let lambret: AnimalKind;
let ringtail: AnimalKind;
let cat: AnimalKind;

/** The light, as `canSee` answers it: `lit` sees every detail, `dim` a figure only. */
let light: 'lit' | 'dim' | 'dark' = 'lit';

beforeAll(async () => {
  vi.spyOn(DocumentApi, 'read').mockResolvedValue({
    getData: () => ({ knows: [P.mammalia, P.procyonidae, P.cat, P.fish, P.canidae, P.equidae] }),
  } as never);
  await Stuff._recognitionFace()!.warmRungRead();
});

beforeEach(() => {
  StuffApi.clearAll();
  light = 'lit';
  installV1QuantityTagTables();
  buildModality('vision');
  vi.spyOn(VisionModality.prototype, 'canSee').mockImplementation(
    (_v, _t, detail = 'figure') => light === 'lit' || (light === 'dim' && (detail === 'shape' || detail === 'figure')),
  );
  vi.spyOn(Viewer.prototype, 'competenceBandCached').mockImplementation(function (this: Viewer) {
    return BANDS.get(this) ?? 'untrained';
  });
  rung(P.animalia, 'Animalia', 'kingdom', null, 'an animal');
  rung(`${SP}/animalia/chordata`, 'Chordata', 'phylum', P.animalia);
  rung(P.mammalia, 'Mammalia', 'class', `${SP}/animalia/chordata`, 'a mammal', [{ key: 'fur', words: 'a coat of fur', detail: 'detail' }]);
  rung(P.carnivora, 'Carnivora', 'order', P.mammalia);
  rung(P.procyonidae, 'Procyonidae', 'family', P.carnivora, 'something like a cat', [
    { key: 'ringed-tail', words: 'a long tail ringed in bands', detail: 'detail' },
  ]);
  rung(P.felidae, 'Felidae', 'family', P.carnivora);
  rung(P.fish, 'Actinopterygii', 'class', `${SP}/animalia/chordata`, 'a fish', [
    { key: 'fins', words: 'a finned and scaled body', detail: 'detail' },
  ]);
  rung(P.canidae, 'Canidae', 'family', P.carnivora, 'something like a dog', [
    { key: 'canid-muzzle', words: 'a long muzzle and upright ears', detail: 'detail' },
  ]);
  rung(`${SP}/animalia/chordata/mammalia/perissodactyla`, 'Perissodactyla', 'order', P.mammalia);
  rung(P.equidae, 'Equidae', 'family', `${SP}/animalia/chordata/mammalia/perissodactyla`, 'something like a horse', [
    { key: 'mane-and-hooves', words: 'a long face, a mane and single hooves', detail: 'detail' },
  ]);
  const masked = { key: 'masked-face', words: 'a pale mask about the eyes', detail: 'detail', skill: 'novice' };
  lambret = kind(P.lambret, 'lambret', P.procyonidae, 3, [
    masked,
    { key: 'glowing-rings', words: 'a tail ringed in faintly glowing bands', detail: 'detail', skill: 'novice' },
  ]);
  ringtail = kind(P.ringtail, 'ringtail', P.procyonidae, 1, [masked]);
  cat = kind(P.cat, 'cat', P.felidae, 4);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
  for (const s of [...BANDS.keys()]) BANDS.delete(s);
});

describe('the transcript — five viewers, five lines', () => {
  it('a newcomer reads an unfamiliar lambret as *something like a cat*', () => {
    const beast = body('/obj/lambret', lambret);
    expect(beast.describeFor(viewer())).toBe('something like a cat');
    expect(beast.rungFor(viewer())?.node).toBe(P.procyonidae);
  });

  it('⭐ G1 — a named animal keeps its public name; only its kind is the viewer\'s', () => {
    const pilot = body('/obj/pilot', lambret, 'Pilot');
    expect(pilot.describeFor(viewer())).toBe('Pilot, something like a cat');
  });

  it('told: *Pilot, a lambret* — the belief wins, true or not', () => {
    const pilot = body('/obj/pilot', lambret, 'Pilot');
    const told = viewer();
    told.know(RECOGNITION, pilot.getIdentityPath()!, { knownAs: 'Pilot', believedKind: P.lambret });
    expect(pilot.describeFor(told)).toBe('Pilot, a lambret');
    expect(pilot.rungFor(told)?.how).toBe('told');
  });

  it('a natural historian, never told, reads *a lambret* from its marks', () => {
    const beast = body('/obj/lambret', lambret);
    const read = beast.rungFor(viewer('novice'));
    expect(read?.folkName).toBe('a lambret');
    expect(read?.how).toBe('skill');
    expect(beast.describeFor(viewer('novice'))).toBe('a lambret');
  });

  it('lights out: *some small animal* — no mark is read, the floor is sized', () => {
    light = 'dim';
    const beast = body('/obj/lambret', lambret);
    expect(beast.describeFor(viewer('expert'))).toBe('some small animal');
    expect(beast.rungFor(viewer())?.how).toBe('floor');
  });

  it('⭐ too dark to make out: an animal is its floor, never *someone* (a person\'s word)', () => {
    light = 'dark';
    const pilot = body('/obj/pilot', lambret, 'Pilot');
    const read = pilot.rungFor(viewer());
    expect(read?.how).toBe('floor');
    expect(read?.folkName).toBe('some small animal');
    expect(pilot.describeFor(viewer())).not.toMatch(/someone/);
    expect(pilot.describeFor(viewer())).toMatch(/some small animal/);
  });

  it('an animal nothing names, with no viewer, is its floor — not *someone*', () => {
    const nameless = body('/obj/nameless', kind(`${SP}/nameless`, '', P.procyonidae, 3));
    expect(nameless.unnamedPhrase().render()).toBe('some small animal');
  });

  it('an everyday cat is named outright — known by sight to everyone', () => {
    const tabby = body('/obj/cat', cat);
    expect(tabby.describeFor(viewer())).toBe('a cat');
    expect(tabby.rungFor(viewer())?.how).toBe('familiar');
  });

  it('G1b — an authored description shows as today', () => {
    const stray = body('/obj/cat', cat);
    stray.setShortDescription('thin cat');
    light = 'dim';
    expect(stray.describeFor(viewer())).toBe('a thin cat');
  });

  it('G15 — the size word by mass: a tiny ringtail, an unsized wolf-sized beast', () => {
    light = 'dim';
    const small = body('/obj/ringtail', kind(`${SP}/mouse`, 'mouse', P.mammalia, 0.02));
    expect(small.describeFor(viewer())).toBe('some tiny animal');
    const mid = body('/obj/beast', kind(`${SP}/beast`, 'beast', P.mammalia, 60));
    expect(mid.describeFor(viewer())).toBe('an animal');
    const big = body('/obj/ox', kind(`${SP}/ox`, 'ox', P.mammalia, 700));
    expect(big.describeFor(viewer())).toBe('some large animal');
  });
});

describe('the owner\'s folk names (2026-12-16) — a kind you do not know, at its rung', () => {
  it('a fish you cannot name reads *a fish*', () => {
    const pike = body('/obj/pike', kind(`${SP}/pike`, 'pike', P.fish, 5));
    expect(pike.describeFor(viewer())).toBe('a fish');
  });

  it('a dog-family animal you cannot name reads *something like a dog*', () => {
    const jackal = body('/obj/jackal', kind(`${SP}/jackal`, 'jackal', P.canidae, 10));
    expect(jackal.describeFor(viewer())).toBe('something like a dog');
  });

  it('a horse-family animal you cannot name reads *something like a horse*', () => {
    const zebra = body('/obj/zebra', kind(`${SP}/zebra`, 'zebra', P.equidae, 350));
    expect(zebra.describeFor(viewer())).toBe('something like a horse');
  });
});

describe('being wrong (D12 step 4)', () => {
  it('⭐ knows the ringtail, not the lambret, cannot read the glow → *a ringtail*', () => {
    const beast = body('/obj/lambret', lambret);
    const v = viewer();
    v.know(IDENTIFICATION, P.ringtail, { encounters: 3, lastEncounterDay: 1 });
    const read = beast.rungFor(v);
    expect(read?.folkName).toBe('a ringtail');
    expect(read?.mistaken).toBe(true);
    expect(beast.describeFor(v)).toBe('a ringtail');
  });

  it('…and the one who CAN read the glow is not fooled', () => {
    const beast = body('/obj/lambret', lambret);
    const v = viewer('novice');
    v.know(IDENTIFICATION, P.ringtail, { encounters: 3, lastEncounterDay: 1 });
    expect(beast.describeFor(v)).toBe('a lambret');
  });

  it('a real ringtail reads as one to the viewer who knows it', () => {
    const v = viewer();
    v.know(IDENTIFICATION, P.ringtail, { encounters: 3, lastEncounterDay: 1 });
    expect(body('/obj/ringtail', ringtail).describeFor(v)).toBe('a ringtail');
  });
});

describe('what is remembered', () => {
  it('⭐ a told name is a learned record — it survives a restart (read back)', () => {
    const pilot = body('/obj/pilot', lambret, 'Pilot');
    const before = viewer();
    before.know(RECOGNITION, pilot.getIdentityPath()!, { knownAs: 'Pilot', believedKind: P.lambret });
    const saved = before.learnedBeliefs().filter((r) => r.realm === RECOGNITION);
    expect(saved).toHaveLength(1);
    // A restart: a fresh body of the same viewer loads what was saved.
    const after = viewer();
    for (const r of saved) after.loadBelief(JSON.parse(JSON.stringify(r)));
    expect(pilot.describeFor(after)).toBe('Pilot, a lambret');
  });

  it('⭐ G4 — familiar after encounters on three DIFFERENT game days', async () => {
    const beast = body('/obj/ringtail', ringtail);
    const v = viewer();
    expect(beast.describeFor(v)).toBe('something like a cat');
    await asModule('/platform/idea/api/PerceptionLogic#PerceptionLogic', () => v.noteSeen([beast]));
    await asModule('/platform/idea/api/PerceptionLogic#PerceptionLogic', () => v.noteSeen([beast])); // the same day counts once
    expect(v.recall(IDENTIFICATION, P.ringtail)?.payload.encounters).toBe(1);
    WorldClockApi.advance('1 day');
    await asModule('/platform/idea/api/PerceptionLogic#PerceptionLogic', () => v.noteSeen([beast]));
    expect(beast.describeFor(v)).toBe('something like a cat');
    WorldClockApi.advance('1 day');
    await asModule('/platform/idea/api/PerceptionLogic#PerceptionLogic', () => v.noteSeen([beast]));
    expect(v.recall(IDENTIFICATION, P.ringtail)?.payload.encounters).toBe(3);
    expect(beast.describeFor(v)).toBe('a ringtail');
    expect(v.learnedBeliefs().some((r) => r.referent === P.ringtail)).toBe(true);
  });

  it('nothing is learned in the dark — an encounter is a close look', async () => {
    light = 'dim';
    const beast = body('/obj/ringtail', ringtail);
    const v = viewer();
    await asModule('/platform/idea/api/PerceptionLogic#PerceptionLogic', () => v.noteSeen([beast]));
    expect(v.recall(IDENTIFICATION, P.ringtail)).toBeNull();
  });

  it('⭐ D14 — told apart by skill, unfamiliar: one natural-history exercise a day', async () => {
    const beast = body('/obj/lambret', lambret);
    const v = viewer('novice');
    const spy = vi.spyOn(Viewer.prototype, 'recordExercise').mockResolvedValue(undefined);
    await asModule('/platform/idea/api/PerceptionLogic#PerceptionLogic', () => v.noteSeen([beast]));
    await asModule('/platform/idea/api/PerceptionLogic#PerceptionLogic', () => v.noteSeen([beast]));
    expect(spy).toHaveBeenCalledTimes(1);
    const [exercise, result] = spy.mock.calls[0]!;
    expect(exercise.lines[0]).toEqual({ discipline: 'natural-history', difficulty: 'easy' });
    expect(result.outcome).toBe('success');
  });

  it('⭐ count the attempt (owner 2026-12-16) — a newcomer who cannot name it is exercised, at the easiest grade', async () => {
    const beast = body('/obj/lambret', lambret);
    const v = viewer();
    expect(beast.describeFor(v)).toBe('something like a cat');
    const spy = vi.spyOn(Viewer.prototype, 'recordExercise').mockResolvedValue(undefined);
    await asModule('/platform/idea/api/PerceptionLogic#PerceptionLogic', () => v.noteSeen([beast]));
    await asModule('/platform/idea/api/PerceptionLogic#PerceptionLogic', () => v.noteSeen([beast])); // still once a game day per kind
    expect(spy).toHaveBeenCalledTimes(1);
    const [exercise, result] = spy.mock.calls[0]!;
    expect(exercise.lines[0]).toEqual({ discipline: 'natural-history', difficulty: 'trivial' });
    expect(exercise.definition).toBe(P.lambret);
    expect(result.outcome).toBe('success');
    WorldClockApi.advance('1 day');
    await asModule('/platform/idea/api/PerceptionLogic#PerceptionLogic', () => v.noteSeen([beast]));
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('⭐ the floor seen closely is an encounter and an exercise — nothing resolved, still looked at', async () => {
    const lancelet = body('/obj/lancelet', kind(`${SP}/lancelet`, 'lancelet', `${SP}/animalia/chordata`, 0.01));
    const v = viewer();
    expect(lancelet.rungFor(v)?.how).toBe('floor');
    const spy = vi.spyOn(Viewer.prototype, 'recordExercise').mockResolvedValue(undefined);
    await asModule('/platform/idea/api/PerceptionLogic#PerceptionLogic', () => v.noteSeen([lancelet]));
    expect(v.recall(IDENTIFICATION, `${SP}/lancelet`)?.payload.encounters).toBe(1);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]![0].lines[0]).toEqual({ discipline: 'natural-history', difficulty: 'trivial' });
  });

  it('a familiar kind exercises nothing', async () => {
    const v = viewer('expert');
    const spy = vi.spyOn(Viewer.prototype, 'recordExercise').mockResolvedValue(undefined);
    await asModule('/platform/idea/api/PerceptionLogic#PerceptionLogic', () => v.noteSeen([body('/obj/cat', cat)]));
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('the channel handle has no species (D15 / no species on a channel)', () => {
  it('handlePhrase() with no viewer never names the kind; with one it is their rung', () => {
    const beast = body('/obj/lambret', lambret);
    // An animal is never *someone* (a person's word): with no viewer, its floor.
    expect(beast.handlePhrase().render()).toBe('some small animal');
    expect(beast.handlePhrase(viewer()).render()).toBe('something like a cat');
  });
});

describe('FieldMark — a typo throws (P3)', () => {
  it('refuses an unknown sense, detail or skill, and a detail on a non-vision mark', () => {
    expect(() => new FieldMark({ key: 'k', words: 'w', sense: 'taste' as never })).toThrow(/unknown sense/);
    expect(() => new FieldMark({ key: 'k', words: 'w', detail: 'blurry' as never })).toThrow(/unknown detail/);
    expect(() => new FieldMark({ key: 'k', words: 'w', skill: 'guru' as never })).toThrow(/unknown skill/);
    expect(() => new FieldMark({ key: 'k', words: 'w', sense: 'smell', detail: 'fine' })).toThrow(/only a vision mark/);
    expect(() => new FieldMark({ key: 'k', words: 'w', colour: 'red' } as never)).toThrow(/unknown key/);
    expect(() => lambret.setMarks([{ key: 'a', words: 'x' }, { key: 'a', words: 'y' }])).toThrow(/stated twice/);
  });

  it('a Clade refuses an unknown rank', () => {
    expect(() => rung(`${SP}/x`, 'X', 'tribe', null)).toThrow(/unknown rank/);
  });
});
